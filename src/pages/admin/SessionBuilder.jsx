import { useState, useEffect, useMemo, lazy, Suspense } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors,
} from '@dnd-kit/core'
import {
  arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { supabase } from '../../lib/supabase'
import { checkSequence, unmetMessage } from '../../lib/displayDeps'
import { nodeBehaviour } from '../../lib/templateNodes'
// every step component comes with it, so it loads on the first Preview click
const StepPreviewModal = lazy(() => import('../../components/study/StepPreviewModal'))

const CATEGORY_ORDER  = ['game', 'questionnaire', 'vas', 'display', 'likert_slider', 'numeric_slider', 'multiple_choice', 'open_list', 'open_text', 'hierarchy', 'assessment', 'video', 'form', 'physio', 'training', 'embedded_practice', 'practice_task', 'midpoint', 'assignment', 'bre_task', 'assessment_leadin', 'daily_welcome', 'daily_farewell']
const CATEGORY_LABELS = {
  game: 'Games', questionnaire: 'Questionnaires', vas: 'VAS', display: 'Displays',
  likert_slider: 'Likert Sliders', numeric_slider: 'Numeric Sliders',
  multiple_choice: 'Multiple Choice', open_list: 'Open Text Lists',
  open_text: 'Open Text Responses',
  hierarchy: 'Belief Hierarchies', assessment: 'Assessments',
  form: 'Forms', physio: 'Physio', training: 'Training Modules', embedded_practice: 'Embedded Practices', practice_task: 'Practice Tasks', midpoint: 'Midpoint',
  video: 'Videos', assessment_leadin: 'Assessment Lead-ins',
  daily_welcome: 'Daily Welcome', daily_farewell: 'Daily Farewell',
  // Sets a slot mid-session (studies.assignment_slot_rules): route by score, or a
  // conditional draw. One activity per slot; the subcategory is the slot key.
  assignment: 'Assignments',
  bre_task: 'Breath Attention tasks',
}

// Picker sections mirror the admin sidebar hierarchy (Norm, 2026-08-25):
// Instruments (in the sidebar's own order — the combined "VAS & Sliders" split
// into VAS / Likert Sliders / Numeric Sliders / Multiple Choice / Open Text
// Lists / Belief Hierarchies / Assessments), Media, then the study-flow steps.
// Categories missing from a session's data simply don't render; unknown
// categories fall into Steps.
const PICKER_SECTIONS = [
  { header: 'Instruments', cats: ['questionnaire', 'vas', 'display', 'likert_slider', 'numeric_slider', 'multiple_choice', 'open_list', 'open_text', 'hierarchy', 'assessment'] },
  { header: 'Media',       cats: ['game', 'video'] },
  { header: 'Study steps', cats: ['form', 'physio', 'training', 'embedded_practice', 'practice_task', 'midpoint', 'assignment', 'bre_task', 'assessment_leadin', 'daily_welcome', 'daily_farewell'] },
]

// Adopted instrument categories whose library may still be empty (the seeds
// migration is applied after promotion — see 20260825_composable_instrument_
// seeds.sql). An empty one renders as a disabled "pending" row so the picker
// hierarchy always matches the sidebar; the placeholder retires itself the
// moment a real instrument of that category exists.
const PENDING_CATEGORIES = ['likert_slider', 'multiple_choice', 'open_list', 'open_text', 'hierarchy']

// Display category for the picker: numeric sliders and assessment packages
// are recategorized by the seeds migration, but rows created before it (or by
// a create-flow that still writes category 'vas') carry the old category with
// the same subcategory prefix — so the split is derived, not trusted to the
// stored value.
function displayCategory(act) {
  if (act.category === 'vas') {
    if (act.subcategory?.startsWith('slider_'))  return 'numeric_slider'
    if (act.subcategory?.startsWith('vas_pkg_')) return 'assessment'
  }
  return act.category
}

function useActivities() {
  return useQuery({
    queryKey: ['activities'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('activities')
        .select('id, label, category, subcategory, estimated_minutes')
        .order('label')
      if (error) throw error
      return data ?? []
    },
  })
}

function useTrainingModules() {
  return useQuery({
    queryKey: ['intervention-modules-picker'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('intervention_modules')
        .select('id, module_id, condition, phase, lesson, title')
        .order('condition').order('phase').order('lesson')
      if (error) throw error
      return data ?? []
    },
  })
}

// Uploaded questionnaires from the questionnaires table — shown alongside
// hardcoded activity-based questionnaires in the picker.
function useUploadedQuestionnaires() {
  return useQuery({
    queryKey: ['questionnaires-picker'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('questionnaires')
        .select('id, slug, name')
        .order('name')
      if (error) throw error
      return data ?? []
    },
  })
}

function useSession(id) {
  return useQuery({
    queryKey: ['session-template', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('session_templates')
        .select(`
          id, label, description, folder,
          session_template_nodes(id, order_index, activity_id, questionnaire_id, module_id, label,
            shuffle_group, show_if, debrief_form_id,
            activities(id, label, category, subcategory, estimated_minutes),
            questionnaires(id, name, slug)
          )
        `)
        .eq('id', id)
        .single()
      if (error) throw error
      return data
    },
  })
}

// A sequence item as the node a session would hand StepDispatcher (the shape
// SessionDemoModal builds), for the per-step Preview button. Unsaved items work
// too: everything needed is on the item.
function previewNode(item) {
  const base = { id: item._key, label: item.label }
  if (item.module_id) {
    return { ...base, module_id: item.module_id,
      activities: { id: null, category: 'training', subcategory: item.module_id, label: item.label } }
  }
  if (item.questionnaire_id) {
    return { ...base, questionnaire_id: item.questionnaire_id,
      activities: { id: item.questionnaire_id, category: 'questionnaire', subcategory: item.questionnaire_slug ?? null, label: item.label } }
  }
  return { ...base, activity_id: item.activity_id,
    activities: { id: item.activity_id, category: item.activity_category ?? item.category, subcategory: item.subcategory ?? null, label: item.label } }
}

function SortableItem({ item, onRemove, onPreview, verdict }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item._key })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }
  const hasWarnings = (verdict?.unmet?.length ?? 0) > 0
  return (
    <div ref={setNodeRef} style={{ ...S.seqItemWrap, ...style }}>
      <div style={{ ...S.seqItem, ...(hasWarnings ? S.seqItemWarn : {}) }}>
        <span style={S.dragHandle} {...attributes} {...listeners}>⠿</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <span style={S.seqLabel}>{item.label}</span>
          {item.category && <span style={S.seqCat}>{item.category}</span>}
        </div>
        {item.estimated_minutes ? (
          <span style={S.seqMin}>{item.estimated_minutes}m</span>
        ) : null}
        <button type="button" style={S.previewBtn} onClick={() => onPreview(item)}
          title="See this step as a participant would. Nothing is saved.">Preview</button>
        <button style={S.removeBtn} onClick={() => onRemove(item._key)}>×</button>
      </div>
      {hasWarnings && (
        <div style={S.depWarnBox}>
          {verdict.unmet.map((u, i) => (
            <div key={i} style={S.depWarnLine}>⚠ {unmetMessage(u)}</div>
          ))}
        </div>
      )}
      {verdict?.slots?.length > 0 && (
        <div style={S.depSlotLine}>
          Expects condition slot{verdict.slots.length > 1 ? 's' : ''}{' '}
          {verdict.slots.map(s => `"${s}"`).join(', ')} — define on the study's Condition assignment card.
        </div>
      )}
    </div>
  )
}

export default function SessionBuilder() {
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const isNew = !id

  const { data: activities = [] }            = useActivities()
  const { data: uploadedQuestionnaires = [] } = useUploadedQuestionnaires()
  const { data: trainingModules = [] }       = useTrainingModules()
  const { data: existing, isLoading }        = useSession(id)

  const [label,         setLabel]         = useState('')
  const [description,   setDescription]   = useState('')
  const [folder,        setFolder]        = useState('')
  const [sequence,      setSequence]      = useState([])
  const [error,         setError]         = useState(null)
  const [collapsedCats, setCollapsedCats] = useState(new Set(CATEGORY_ORDER))
  const [previewItem,   setPreviewItem]   = useState(null)

  function toggleCat(cat) {
    setCollapsedCats(prev => {
      const next = new Set(prev)
      next.has(cat) ? next.delete(cat) : next.add(cat)
      return next
    })
  }

  useEffect(() => {
    if (!existing) return
    setLabel(existing.label ?? '')
    setDescription(existing.description ?? '')
    setFolder(existing.folder ?? '')
    const sorted = [...(existing.session_template_nodes ?? [])].sort(
      (a, b) => a.order_index - b.order_index
    )
    setSequence(sorted.map((n, i) => ({
      _key:              `existing-${n.id}-${i}`,
      activity_id:       n.activity_id      ?? null,
      questionnaire_id:  n.questionnaire_id ?? null,
      questionnaire_slug: n.questionnaires?.slug ?? null,
      module_id:         n.module_id        ?? null,
      label:             n.activities?.label ?? n.questionnaires?.name ?? n.label,
      activity_category: n.activities?.category ?? null,
      category:          n.module_id ? 'training' : (n.activities ? displayCategory(n.activities) : 'questionnaire'),
      subcategory:       n.activities?.subcategory ?? null,
      estimated_minutes: n.activities?.estimated_minutes ?? null,
      // Kept through a save: dropping show_if or debrief_form_id changes what
      // participants are given without anything looking different here.
      ...nodeBehaviour(n),
    })))
  }, [existing])

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  function handleDragEnd(event) {
    const { active, over } = event
    if (active.id !== over?.id) {
      setSequence(prev => {
        const oldIdx = prev.findIndex(i => i._key === active.id)
        const newIdx = prev.findIndex(i => i._key === over.id)
        return arrayMove(prev, oldIdx, newIdx)
      })
    }
  }

  // Handles activities-table items, uploaded questionnaires, and training modules.
  function addItem(act) {
    if (act._source === 'training') {
      setSequence(prev => [...prev, {
        _key:              `tm-${act.module_id}-${Date.now()}`,
        activity_id:       null,
        questionnaire_id:  null,
        module_id:         act.module_id,
        label:             act.label,
        category:          'training',
        estimated_minutes: null,
      }])
    } else if (act._source === 'uploaded') {
      setSequence(prev => [...prev, {
        _key:             `q-${act.id}-${Date.now()}`,
        activity_id:      null,
        questionnaire_id: act.id,
        questionnaire_slug: act.slug ?? null,
        module_id:        null,
        label:            act.label,
        category:         'questionnaire',
        estimated_minutes: null,
      }])
    } else {
      setSequence(prev => [...prev, {
        _key:              `${act.id}-${Date.now()}`,
        activity_id:       act.id,
        questionnaire_id:  null,
        module_id:         null,
        label:             act.label,
        category:          displayCategory(act),
        activity_category: act.category,
        subcategory:       act.subcategory ?? null,
        estimated_minutes: act.estimated_minutes,
      }])
    }
  }

  // ── Display dependency checking ─────────────────────────────────────────
  // Blocks for any displays in the sequence (lazy, only when present).
  const displaySlugs = [...new Set(
    sequence.filter(i => i.category === 'display' && i.subcategory).map(i => i.subcategory)
  )].sort()
  const { data: displayBlocksMap = {} } = useQuery({
    queryKey: ['display-blocks', displaySlugs.join(',')],
    enabled: displaySlugs.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('displays').select('slug, blocks').in('slug', displaySlugs)
      if (error) throw error
      return Object.fromEntries((data ?? []).map(d => [d.slug, d.blocks ?? []]))
    },
  })

  // Contents of any VAS packages in the sequence, resolved to typed slugs,
  // so packaged sliders/scales count as variable producers. Matched on the
  // vas_pkg_ prefix alone: the stored category is 'vas' before the seeds
  // migration and 'assessment' after it, and the prefix is stable across both.
  const pkgSlugs = [...new Set(
    sequence.filter(i => i.subcategory?.startsWith('vas_pkg_'))
            .map(i => i.subcategory.slice(8))
  )].sort()
  const { data: pkgContentsMap = {} } = useQuery({
    queryKey: ['pkg-contents', pkgSlugs.join(',')],
    enabled: pkgSlugs.length > 0,
    queryFn: async () => {
      const { data: pkgs, error } = await supabase
        .from('vas_packages').select('slug, items, scale_ids').in('slug', pkgSlugs)
      if (error) throw error
      const itemsOf = p => p.items ?? (p.scale_ids ?? []).map(sid => ({ type: 'vas', id: sid }))
      const vasIds = [], sliderIds = []
      for (const p of pkgs ?? []) {
        for (const it of itemsOf(p)) (it.type === 'slider' ? sliderIds : vasIds).push(it.id)
      }
      const [vasRows, sliderRows] = await Promise.all([
        vasIds.length
          ? supabase.from('vas_scales').select('id, slug').in('id', vasIds).then(r => r.data ?? [])
          : [],
        sliderIds.length
          ? supabase.from('slider_scales').select('id, slug').in('id', sliderIds).then(r => r.data ?? [])
          : [],
      ])
      const slugById = {
        vas:    Object.fromEntries(vasRows.map(r => [r.id, r.slug])),
        slider: Object.fromEntries(sliderRows.map(r => [r.id, r.slug])),
      }
      const map = {}
      for (const p of pkgs ?? []) {
        map[p.slug] = itemsOf(p).map(it => {
          const type = it.type === 'slider' ? 'slider' : 'vas'
          return { type, slug: slugById[type][it.id] }
        }).filter(c => c.slug)
      }
      return map
    },
  })

  // Aligned with sequence: null for non-displays, else { unmet, slots }.
  const verdicts = useMemo(
    () => checkSequence(sequence, displayBlocksMap, pkgContentsMap),
    [sequence, displayBlocksMap, pkgContentsMap]
  )

  function removeItem(key) {
    const removed = sequence.find(i => i._key === key)
    const nextSeq = sequence.filter(i => i._key !== key)

    // Look ahead: does removing this break variables a later display uses?
    const before = checkSequence(sequence, displayBlocksMap, pkgContentsMap)
    const after  = checkSequence(nextSeq,  displayBlocksMap, pkgContentsMap)
    const broken = []
    nextSeq.forEach((item, i) => {
      if (item.category !== 'display') return
      const beforeIdx = sequence.findIndex(s => s._key === item._key)
      const prevUnmet = new Set((before[beforeIdx]?.unmet ?? []).map(u => u.token))
      for (const u of after[i]?.unmet ?? []) {
        if (!prevUnmet.has(u.token)) broken.push(`"${item.label}" loses {{${u.token}}}`)
      }
    })
    if (broken.length) {
      const ok = window.confirm(
        `Removing "${removed?.label}" breaks variables used by later displays:\n\n` +
        broken.join('\n') +
        `\n\nThose variables will show as "—" to participants. Remove anyway?`
      )
      if (!ok) return
    }
    setSequence(nextSeq)
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!label.trim()) throw new Error('Label is required.')
      const buildNodes = (tmplId) =>
        sequence.map((item, i) => ({
          session_template_id: tmplId,
          order_index:         i,
          activity_id:         item.activity_id    ?? null,
          questionnaire_id:    item.questionnaire_id ?? null,
          module_id:           item.module_id      ?? null,
          label:               item.label,
          ...nodeBehaviour(item),
        }))

      if (isNew) {
        const { data: tmpl, error: te } = await supabase
          .from('session_templates')
          .insert({ label: label.trim(), description: description.trim() || null, folder: folder.trim() || null })
          .select('id').single()
        if (te) throw te
        if (sequence.length) {
          const { error: ne } = await supabase.from('session_template_nodes').insert(buildNodes(tmpl.id))
          if (ne) throw ne
        }
        return tmpl.id
      } else {
        const { error: ue } = await supabase
          .from('session_templates')
          .update({ label: label.trim(), description: description.trim() || null, folder: folder.trim() || null })
          .eq('id', id)
        if (ue) throw ue
        await supabase.from('session_template_nodes').delete().eq('session_template_id', id)
        if (sequence.length) {
          const { error: ne } = await supabase.from('session_template_nodes').insert(buildNodes(id))
          if (ne) throw ne
        }
        return id
      }
    },
    onSuccess: (newId) => {
      qc.invalidateQueries({ queryKey: ['session-templates'] })
      qc.invalidateQueries({ queryKey: ['session-template', id] })
      navigate(`/admin/sessions/${newId}`)
    },
    onError: (e) => setError(e.message),
  })

  // Build the grouped picker: activities + uploaded questionnaires + training modules.
  const grouped = CATEGORY_ORDER.reduce((acc, cat) => {
    const actItems = activities.filter(a => displayCategory(a) === cat)
    if (cat === 'questionnaire') {
      const uploadedItems = uploadedQuestionnaires.map(q => ({
        _source: 'uploaded', id: q.id, label: q.name, slug: q.slug,
        category: 'questionnaire', estimated_minutes: null,
      }))
      const combined = [...actItems, ...uploadedItems]
      if (combined.length) acc[cat] = combined
    } else if (cat === 'training') {
      const tmItems = trainingModules.map(m => ({
        _source:   'training',
        id:        m.id,
        module_id: m.module_id,
        label:     `${m.title} (P${m.phase === 'phase1' ? 1 : 2} D${m.lesson})`,
        category:  'training',
        estimated_minutes: null,
      }))
      if (tmItems.length) acc[cat] = tmItems
    } else if (actItems.length) {
      acc[cat] = actItems
    }
    return acc
  }, {})
  const uncategorized = activities.filter(a => !CATEGORY_ORDER.includes(a.category))
  if (uncategorized.length) grouped['other'] = uncategorized

  const totalMinutes = sequence.reduce((sum, i) => sum + (i.estimated_minutes ?? 0), 0)
  const empty = activities.length === 0 && uploadedQuestionnaires.length === 0 && trainingModules.length === 0

  if (!isNew && isLoading) return <p style={S.muted}>Loading…</p>

  return (
    <div>
      <div style={S.header}>
        <div>
          <h1 style={S.h1}>{isNew ? 'New Session' : 'Edit Session'}</h1>
          <p style={S.sub}>Build an ordered sequence of activities.</p>
        </div>
        <button
          style={{ ...S.btnPrimary, opacity: save.isPending ? 0.7 : 1 }}
          onClick={() => { setError(null); save.mutate() }}
          disabled={save.isPending}
        >
          {save.isPending ? 'Saving…' : 'Save session'}
        </button>
      </div>

      {error && <p style={S.errMsg}>{error}</p>}

      <div style={S.fields}>
        <label style={S.fieldLabel}>Label <span style={{ color: '#e04' }}>*</span></label>
        <input
          style={S.input}
          value={label}
          onChange={e => setLabel(e.target.value)}
          placeholder="e.g. Baseline intake"
        />
        <label style={{ ...S.fieldLabel, marginTop: 12 }}>Description</label>
        <textarea
          style={{ ...S.input, minHeight: 64, resize: 'vertical' }}
          value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder="Optional notes for this session"
        />
      </div>

      <div style={S.columns}>
        {/* Activity picker */}
        <div style={S.panel}>
          <p style={S.panelTitle}>Activities</p>
          {empty && <p style={S.muted}>No activities in the database yet.</p>}
          {(() => {
            const placed = new Set(PICKER_SECTIONS.flatMap(s => s.cats))
            const strays = Object.keys(grouped).filter(c => !placed.has(c))
            const sections = PICKER_SECTIONS.map((s, i) =>
              i === PICKER_SECTIONS.length - 1 ? { ...s, cats: [...s.cats, ...strays] } : s)
            return sections.map(section => {
              const present = section.cats.filter(c => grouped[c]?.length)
              const isInstruments = section.header === 'Instruments'
              if (!present.length && !isInstruments) return null
              return (
                <div key={section.header} style={{ marginBottom: 20 }}>
                  <p style={{
                    fontFamily: '"Space Mono", monospace', fontSize: 12, letterSpacing: '0.1em',
                    textTransform: 'uppercase', color: 'var(--gy)', margin: '0 0 8px',
                    borderBottom: '1px solid var(--bd)', paddingBottom: 4,
                  }}>{section.header}</p>
                  {present.map(cat => (
                    <div key={cat} style={{ marginBottom: 16 }}>
                      <button style={S.catToggle} onClick={() => toggleCat(cat)}>
                        <span>{CATEGORY_LABELS[cat] ?? cat}</span>
                        <span style={S.catChevron}>{collapsedCats.has(cat) ? '▶' : '▼'}</span>
                      </button>
                      {!collapsedCats.has(cat) && grouped[cat].map(act => (
                        <button
                          key={`${act._source ?? 'act'}-${act.id}`}
                          style={S.actBtn}
                          onClick={() => addItem(act)}
                        >
                          <span style={S.actLabel}>{act.label}</span>
                          {act._source === 'uploaded' && (
                            <span style={S.uploadedTag}>uploaded</span>
                          )}
                          {act.estimated_minutes ? (
                            <span style={S.actMin}>{act.estimated_minutes}m</span>
                          ) : null}
                          <span style={S.actAdd}>+</span>
                        </button>
                      ))}
                    </div>
                  ))}
                  {isInstruments && PENDING_CATEGORIES.filter(c => !grouped[c]?.length).map(cat => (
                    <div key={cat} style={{ ...S.actBtn, opacity: 0.5, cursor: 'default' }}
                      title="Adopted — importable once an instrument of this type exists in the library">
                      <span style={S.actLabel}>{CATEGORY_LABELS[cat]}</span>
                      <span style={{
                        fontFamily: '"Space Mono", monospace', fontSize: 12, letterSpacing: '0.06em',
                        textTransform: 'uppercase', color: 'var(--pkd)', background: 'var(--bgp)',
                        padding: '2px 7px', borderRadius: 10, flexShrink: 0,
                      }}>pending</span>
                    </div>
                  ))}
                </div>
              )
            })
          })()}
        </div>

        {/* Sequence */}
        <div style={S.panel}>
          <p style={S.panelTitle}>Sequence</p>
          {sequence.length === 0 ? (
            <p style={S.muted}>Click activities on the left to add them here.</p>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={sequence.map(i => i._key)} strategy={verticalListSortingStrategy}>
                {sequence.map((item, i) => (
                  <SortableItem key={item._key} item={item} onRemove={removeItem} onPreview={setPreviewItem} verdict={verdicts[i]} />
                ))}
              </SortableContext>
            </DndContext>
          )}
          {previewItem && (
            <Suspense fallback={null}>
              <StepPreviewModal node={previewNode(previewItem)} templateId={id} onClose={() => setPreviewItem(null)} />
            </Suspense>
          )}
          {totalMinutes > 0 && (
            <div style={S.totalRow}>
              <span style={S.totalLabel}>Total</span>
              <span style={S.totalVal}>{totalMinutes} min</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const S = {
  header:       { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 24, flexWrap: 'wrap' },
  h1:           { fontFamily: '"DM Serif Display",Georgia,serif', fontSize: 26, fontWeight: 400, color: 'var(--tx)', margin: '0 0 4px' },
  sub:          { fontSize: 14, color: 'var(--tx2)', margin: 0 },
  muted:        { fontSize: 14, color: 'var(--tx3)', margin: '8px 0' },
  errMsg:       { fontSize: 14, color: '#e04', background: '#fff0f0', border: '1px solid #fcc', borderRadius: 8, padding: '8px 14px', marginBottom: 16 },
  fields:       { background: '#fff', border: '1px solid var(--bd)', borderRadius: 10, padding: '18px 20px', marginBottom: 20 },
  fieldLabel:   { display: 'block', fontFamily: '"Space Mono",monospace', fontSize: 12, color: 'var(--tx3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 },
  input:        { width: '100%', fontSize: 14, fontFamily: '"DM Sans",system-ui,sans-serif', border: '1px solid var(--bd)', borderRadius: 8, padding: '8px 12px', color: 'var(--tx)', background: '#fff', boxSizing: 'border-box' },
  columns:      { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 },
  panel:        { background: '#fff', border: '1px solid var(--bd)', borderRadius: 10, padding: '18px 16px', minHeight: 200 },
  panelTitle:   { fontFamily: '"Space Mono",monospace', fontSize: 12, color: 'var(--tx3)', textTransform: 'uppercase', letterSpacing: '0.06em', margin: '0 0 14px' },
  catLabel:     { fontFamily: '"Space Mono",monospace', fontSize: 12, color: 'var(--pkd)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 6px' },
  catToggle:    { display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', background: 'none', border: 'none', padding: '0 0 6px', cursor: 'pointer', fontFamily: '"Space Mono",monospace', fontSize: 12, color: 'var(--pkd)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: 0 },
  catChevron:   { fontSize: 12, opacity: 0.7 },
  actBtn:       { display: 'flex', alignItems: 'center', gap: 8, width: '100%', background: 'none', border: '1px solid var(--bd)', borderRadius: 8, padding: '7px 10px', cursor: 'pointer', marginBottom: 5, textAlign: 'left' },
  actLabel:     { flex: 1, fontSize: 14, color: 'var(--tx)', fontFamily: '"DM Sans",system-ui,sans-serif' },
  uploadedTag:  { fontSize: 12, color: 'var(--tx3)', fontFamily: '"Space Mono",monospace', border: '1px solid var(--bd)', borderRadius: 4, padding: '1px 5px', flexShrink: 0 },
  actMin:       { fontFamily: '"Space Mono",monospace', fontSize: 12, color: 'var(--tx3)' },
  actAdd:       { fontSize: 16, color: 'var(--pkd)', fontWeight: 600, lineHeight: 1 },
  seqItemWrap:  { marginBottom: 6 },
  seqItem:      { display: 'flex', alignItems: 'center', gap: 8, background: 'var(--pkb)', border: '1px solid var(--bd)', borderRadius: 8, padding: '7px 10px', cursor: 'default' },
  seqItemWarn:  { border: '1px solid #e8a33d', background: '#fdf6ec' },
  depWarnBox:   { background: '#fdf6ec', border: '1px solid #f0d9b0', borderTop: 'none', borderRadius: '0 0 8px 8px', padding: '6px 10px', margin: '0 4px' },
  depWarnLine:  { fontSize: 12, color: '#9a6b1f', fontFamily: '"DM Sans",system-ui,sans-serif', lineHeight: 1.5 },
  depSlotLine:  { fontSize: 12, color: 'var(--tx3)', fontFamily: '"DM Sans",system-ui,sans-serif', padding: '4px 10px 0', lineHeight: 1.5 },
  dragHandle:   { fontSize: 16, color: 'var(--tx3)', cursor: 'grab', userSelect: 'none', flexShrink: 0 },
  seqLabel:     { fontSize: 14, color: 'var(--tx)', fontFamily: '"DM Sans",system-ui,sans-serif', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  seqCat:       { fontSize: 12, color: 'var(--tx3)', fontFamily: '"Space Mono",monospace', display: 'block' },
  seqMin:       { fontFamily: '"Space Mono",monospace', fontSize: 12, color: 'var(--tx3)', flexShrink: 0 },
  previewBtn:   { background: 'none', border: '1px solid var(--bd)', borderRadius: 24, padding: '4px 16px', cursor: 'pointer', fontSize: 12, color: 'var(--pkd)', fontFamily: '"DM Sans",system-ui,sans-serif', flexShrink: 0 },
  removeBtn:    { background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, color: 'var(--tx3)', padding: '0 2px', lineHeight: 1, flexShrink: 0 },
  totalRow:     { display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--bd)', marginTop: 12, paddingTop: 10 },
  totalLabel:   { fontFamily: '"Space Mono",monospace', fontSize: 12, color: 'var(--tx3)', textTransform: 'uppercase', letterSpacing: '0.06em' },
  totalVal:     { fontFamily: '"Space Mono",monospace', fontSize: 12, color: 'var(--tx)', fontWeight: 700 },
  btnPrimary:   { display: 'inline-block', background: 'var(--pkd)', color: '#fff', border: 'none', borderRadius: 9, padding: '9px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: '"DM Sans",system-ui,sans-serif', whiteSpace: 'nowrap' },
}
