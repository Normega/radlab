// Where everything stands, for any size of screen. Pure: a place and a size in, positions in CSS px out.
// The painter, the moving parts, the buttons and the page all read the same positions.

import { curve } from './curve.js'
import { FRAME, GATE, HUT, MAST, RELAY, SHED, boxAt, pointAt } from './sizes.js'

export const PLACES = ['shed', 'fence', 'hut', 'relay', 'ridge', 'home']
export const HOUR_OF = { shed: 'morning', fence: 'noon', hut: 'overcast', relay: 'night', ridge: 'dusk', home: 'morning' }

// Each place twice: p for an upright phone, w for a wide screen. All numbers are fractions of the
// picture, except s (the size of a thing) and r, which are in units of the picture's own scale.
const G = {
  shed: {
    p: {
      sun: [0.2, 0.185, 27], sky: [0.3, 0.68], horizon: 0.47,
      clouds: [[0.44, 0.275, 0.2], [0.08, 0.36, 0.24]], drift: [0.42, 0.125, 0.24],
      far: [[0, 0.475], [0.22, 0.45], [0.5, 0.475], [1, 0.46]],
      crest: [[0, 0.505], [0.2, 0.47], [0.42, 0.4], [0.58, 0.325], [0.7, 0.288], [0.82, 0.276], [0.93, 0.28], [1, 0.29]],
      terrace: [[0, 0.53], [0.3, 0.505], [0.6, 0.455], [0.85, 0.42], [1, 0.41]],
      field: [[0.42, 0.55], [0.56, 0.518], [0.76, 0.497], [1.05, 0.492], [1.05, 0.58], [0.42, 0.575]],
      ground: [[0, 0.55], [0.4, 0.565], [0.7, 0.578], [1, 0.565]],
      front: [[0, 0.79], [0.35, 0.808], [0.7, 0.797], [1, 0.777]],
      shed: [0.218, 0.607, 0.98], spars: [0.462, 0.609, 0.9], bench: [0.835, 0.632, 0.6], tree: [0.71, 0.27], farHut: [0.885, 0.25],
      fence: [0.4, 1.02, 9, 21],
      teacher: [0.68, 0.658, 0.36, 'l'], figures: { kitemaker: [0.57, 0.6, 42], bellkeeper: [0.685, null, 25] },
      kites: [[0.62, 0.2, 58], [0.86, 0.155, 50], [0.79, 0.345, 42]],
      grass: [[0.13, 0.7, 0.9], [0.9, 0.7, 1], [0.24, 0.785, 0.9]],
      shelf: [[0.46, 0.45], [0.62, 0.392], [0.76, 0.362], [0.88, 0.352], [1, 0.346]],
      way: {
        crest: [[0.7, 0.4, 3], [0.84, 0.335, 2.4], [0.77, 0.29, 1.8]],
        shelf: [[0.97, 0.44, 4.4], [0.94, 0.4, 3.6], [0.905, 0.357, 3]],
        terrace: [[0.84, 0.6, 11], [0.78, 0.525, 8], [0.88, 0.47, 6], [0.965, 0.418, 4.6]],
        up: [[0.42, 0.7, 20], [0.6, 0.655, 17], [0.76, 0.615, 13], [0.85, 0.57, 10]],
        main: [[0.305, 0.612, 12], [0.36, 0.655, 19], [0.45, 0.72, 30], [0.5, 0.88, 60], [0.38, 1.04, 100]],
      },
    },
    w: {
      sun: [0.335, 0.14, 50], sky: [0.3, 0.72], horizon: 0.58,
      clouds: [[0.74, 0.12, 0.12], [0.47, 0.245, 0.13]], drift: [0.11, 0.27, 0.1],
      far: [[0, 0.595], [0.2, 0.57], [0.5, 0.6], [1, 0.58]],
      crest: [[0, 0.63], [0.25, 0.59], [0.45, 0.52], [0.6, 0.43], [0.72, 0.365], [0.84, 0.342], [1, 0.35]],
      terrace: [[0, 0.66], [0.3, 0.645], [0.6, 0.585], [0.85, 0.53], [1, 0.52]],
      field: [[0.5, 0.71], [0.62, 0.665], [0.78, 0.638], [1.03, 0.635], [1.03, 0.76], [0.5, 0.74]],
      ground: [[0, 0.71], [0.35, 0.725], [0.7, 0.745], [1, 0.725]],
      front: [[0, 0.885], [0.3, 0.872], [0.65, 0.905], [1, 0.88]],
      shed: [0.135, 0.785, 1.66], spars: [0.243, 0.787, 1.5], bench: [0.86, 0.815, 1.25], tree: [0.745, 0.58], farHut: [0.905, 0.5],
      fence: [0.44, 1.01, 13, 40],
      teacher: [0.345, 0.88, 0.53, 'r'], figures: { kitemaker: [0.72, 0.775, 82], bellkeeper: [0.66, null, 47] },
      kites: [[0.7, 0.21, 118], [0.815, 0.315, 104], [0.925, 0.19, 122]],
      grass: [[0.56, 0.88, 1.3], [0.71, 0.85, 1.4], [0.97, 0.8, 1.3]],
      shelf: [[0.5, 0.58], [0.64, 0.5], [0.78, 0.452], [0.9, 0.44], [1, 0.432]],
      way: {
        crest: [[0.8, 0.5, 8], [0.86, 0.42, 6.4], [0.79, 0.36, 5]],
        shelf: [[0.985, 0.56, 13], [0.96, 0.5, 11], [0.92, 0.447, 8]],
        terrace: [[0.72, 0.77, 34], [0.66, 0.68, 24], [0.8, 0.6, 18], [0.965, 0.528, 13]],
        up: [[0.32, 0.865, 58], [0.48, 0.83, 50], [0.64, 0.79, 38], [0.72, 0.73, 28]],
        main: [[0.185, 0.79, 38], [0.25, 0.835, 54], [0.34, 0.875, 74], [0.45, 0.93, 112], [0.5, 1.05, 170]],
      },
    },
  },
  fence: {
    p: {
      sun: [0.3, 0.17, 25], sky: [0.26, 0.6], horizon: 0.41,
      clouds: [[0.46, 0.25, 0.2], [0.16, 0.33, 0.26]], drift: [0.7, 0.13, 0.26],
      far: [[0, 0.41], [0.3, 0.397], [0.6, 0.412], [1, 0.4]],
      crest: [[0.24, 0.5], [0.42, 0.45], [0.56, 0.36], [0.66, 0.302], [0.78, 0.272], [0.9, 0.268], [1, 0.278]],
      terrace: [[0.34, 0.54], [0.54, 0.485], [0.74, 0.425], [0.88, 0.395], [1, 0.385]],
      field: [[-0.05, 0.522], [0.2, 0.512], [0.5, 0.53], [0.84, 0.552], [0.84, 0.62], [-0.05, 0.62]],
      ground: [[0, 0.578], [0.35, 0.59], [0.7, 0.572], [1, 0.54]],
      front: [[0, 0.785], [0.3, 0.772], [0.65, 0.795], [1, 0.81]],
      frame: [0.325, 0.64, 0.86], tree: [0.69, 0.33], farHut: [0.885, 0.36], shed: [0.27, 0.437, 0.15],
      posts: [[-0.05, 0.655, 92], [0.725, 0.622, 64], [0.845, 0.596, 50], [0.93, 0.568, 39], [1.0, 0.538, 31]],
      up: [[1.01, 0.5, 21], [0.93, 0.487, 18], [0.86, 0.474, 15], [0.8, 0.456, 12.5], [0.755, 0.44, 10.5]],
      teacher: [0.685, 0.66, 0.36, 'l'], figures: { bellkeeper: [0.8, 0.607, 46], forecaster: [0.79, null, 24] },
      kites: [[0.2, 0.26, 44], [0.44, 0.19, 52]],
      grass: [[0.06, 0.7, 1], [0.5, 0.72, 0.9], [0.95, 0.71, 1]],
      way: {
        crest: [[0.8, 0.41, 5], [0.9, 0.365, 3.6], [0.82, 0.32, 3], [0.86, 0.272, 2.2]],
        terrace: [[0.985, 0.545, 11], [0.97, 0.485, 8], [0.9, 0.435, 6], [0.887, 0.4, 4.6]],
        main: [[1.0, 0.555, 9], [0.92, 0.605, 15], [0.8, 0.675, 26], [0.7, 0.88, 60], [0.6, 1.04, 100]],
      },
    },
    w: {
      sun: [0.29, 0.13, 46], sky: [0.28, 0.66], horizon: 0.5,
      clouds: [[0.1, 0.2, 0.13], [0.52, 0.15, 0.14], [0.94, 0.19, 0.11]], drift: [0.7, 0.12, 0.1],
      far: [[0, 0.495], [0.3, 0.48], [0.6, 0.5], [1, 0.485]],
      crest: [[0.38, 0.63], [0.52, 0.56], [0.63, 0.44], [0.72, 0.355], [0.82, 0.315], [0.92, 0.308], [1, 0.325]],
      terrace: [[0.44, 0.69], [0.6, 0.62], [0.76, 0.535], [0.88, 0.495], [1, 0.485]],
      field: [[-0.02, 0.655], [0.2, 0.64], [0.45, 0.662], [0.72, 0.695], [0.72, 0.8], [-0.02, 0.8]],
      ground: [[0, 0.745], [0.3, 0.76], [0.65, 0.735], [1, 0.68]],
      front: [[0, 0.9], [0.3, 0.88], [0.62, 0.905], [1, 0.89]],
      frame: [0.165, 0.82, 1.56], tree: [0.755, 0.62], farHut: [0.895, 0.74], shed: [0.41, 0.572, 0.27],
      posts: [[-0.01, 0.835, 170], [0.32, 0.812, 132], [0.45, 0.8, 114], [0.565, 0.782, 98], [0.67, 0.765, 84], [0.765, 0.745, 72], [0.85, 0.725, 62], [0.93, 0.703, 53], [1.005, 0.68, 46]],
      up: [[1.0, 0.632, 35], [0.945, 0.62, 31], [0.89, 0.605, 27], [0.84, 0.588, 23], [0.8, 0.57, 20], [0.77, 0.555, 17]],
      teacher: [0.38, 0.89, 0.53, 'r'], figures: { bellkeeper: [0.375, 0.785, 84], forecaster: [0.84, null, 48] },
      kites: [[0.4, 0.2, 108], [0.6, 0.27, 96]],
      grass: [[0.33, 0.86, 1.4], [0.8, 0.87, 1.4], [0.96, 0.82, 1.4]],
      way: {
        crest: [[0.8, 0.53, 14], [0.89, 0.45, 9], [0.83, 0.39, 7], [0.87, 0.313, 5]],
        terrace: [[0.985, 0.67, 26], [0.955, 0.6, 18], [0.905, 0.545, 14], [0.897, 0.5, 11]],
        main: [[1.0, 0.695, 26], [0.88, 0.765, 40], [0.7, 0.83, 64], [0.56, 0.95, 112], [0.5, 1.05, 170]],
      },
    },
  },
  hut: {
    p: {
      sun: [0.5, 0.2, 22], sky: [0.36, 0.7], horizon: 0.46,
      clouds: [[0.2, 0.15, 0.44], [0.72, 0.12, 0.5], [0.45, 0.215, 0.36]], drift: [0.3, 0.095, 0.3],
      far: [[0, 0.47], [0.3, 0.46], [0.7, 0.468], [1, 0.455]],
      crest: [[0, 0.288], [0.1, 0.273], [0.24, 0.27], [0.36, 0.293], [0.55, 0.375], [0.78, 0.445], [1, 0.475]],
      terrace: [[0, 0.495], [0.25, 0.478], [0.6, 0.505], [1, 0.52]],
      ground: [[0, 0.572], [0.5, 0.58], [1, 0.565]],
      front: [[0, 0.8], [0.4, 0.782], [0.75, 0.8], [1, 0.79]],
      hut: [0.7, 0.618, 0.98], screen: [0.1, 0.632, 0.8], sock: [0.355, 0.583, 0.6], tree: [0.1, 0.48], wall: [0.2, 0.47, 11],
      teacher: [0.28, 0.66, 0.36, 'r'], figures: { forecaster: [0.45, 0.61, 46] },
      kites: [[0.33, 0.2, 46], [0.14, 0.17, 40]],
      grass: [[0.07, 0.71, 0.9], [0.4, 0.7, 0.9], [0.94, 0.7, 1]],
      way: {
        crest: [[0.44, 0.5, 11], [0.24, 0.44, 7.4], [0.3, 0.38, 5.4], [0.14, 0.33, 4], [0.16, 0.274, 3]],
        terrace: [[0.5, 0.595, 17], [0.42, 0.545, 12], [0.45, 0.482, 9]],
        main: [[0.69, 0.62, 30], [0.68, 0.66, 34], [0.6, 0.72, 40], [0.47, 0.87, 62], [0.5, 1.04, 104]],
      },
    },
    w: {
      sun: [0.5, 0.2, 40], sky: [0.36, 0.72], horizon: 0.58,
      clouds: [[0.1, 0.16, 0.24], [0.42, 0.13, 0.28], [0.72, 0.17, 0.24], [0.26, 0.26, 0.18]], drift: [0.55, 0.1, 0.16],
      far: [[0, 0.585], [0.3, 0.57], [0.7, 0.58], [1, 0.56]],
      crest: [[0, 0.365], [0.1, 0.345], [0.22, 0.34], [0.33, 0.37], [0.5, 0.475], [0.7, 0.57], [1, 0.62]],
      terrace: [[0, 0.63], [0.25, 0.605], [0.6, 0.64], [1, 0.66]],
      ground: [[0, 0.73], [0.5, 0.745], [1, 0.725]],
      front: [[0, 0.89], [0.35, 0.87], [0.7, 0.9], [1, 0.88]],
      hut: [0.835, 0.79, 1.72], screen: [0.63, 0.8, 1.45], sock: [0.35, 0.74, 1.25], tree: [0.1, 0.95], wall: [0.18, 0.37, 24],
      teacher: [0.655, 0.88, 0.53, 'l'], talk: [0.05, 0.22, 0.44, 0.54], figures: { forecaster: [0.71, 0.785, 86] },
      kites: [[0.36, 0.2, 100], [0.24, 0.14, 88]],
      grass: [[0.2, 0.84, 1.4], [0.45, 0.86, 1.4], [0.97, 0.86, 1.4]],
      way: {
        crest: [[0.44, 0.65, 30], [0.25, 0.575, 20], [0.31, 0.5, 14], [0.14, 0.43, 10], [0.15, 0.345, 7]],
        terrace: [[0.56, 0.76, 48], [0.46, 0.705, 36], [0.4, 0.62, 26]],
        main: [[0.825, 0.795, 58], [0.815, 0.825, 66], [0.7, 0.865, 84], [0.56, 0.95, 116], [0.5, 1.05, 170]],
      },
    },
  },
  relay: {
    p: {
      sun: [0.72, 0.165, 23], sky: [0.3, 0.66], horizon: 0.44,
      clouds: [[0.44, 0.235, 0.24]], drift: [0.72, 0.3, 0.2],
      far: [[0, 0.437], [0.4, 0.44], [0.72, 0.43], [1, 0.42]],
      crest: [[0, 0.5], [0.12, 0.478], [0.26, 0.482], [0.42, 0.52], [0.6, 0.56], [1, 0.6]],
      ground: [[0, 0.572], [0.4, 0.562], [0.7, 0.572], [1, 0.558]],
      front: [[0, 0.79], [0.35, 0.8], [0.7, 0.785], [1, 0.8]],
      relay: [0.705, 0.622, 0.98], mast: [0.13, 0.605, 0.76], tree: [0.34, 0.2], ferry: [0.24, 0.466],
      teacher: [0.36, 0.665, 0.36, 'r'], figures: { operator: [0.36, 0.612, 46] },
      kites: [[0.4, 0.2, 44]],
      grass: [[0.08, 0.7, 0.9], [0.9, 0.73, 1]],
      way: {
        main: [[0.605, 0.622, 26], [0.58, 0.66, 30], [0.5, 0.72, 36], [0.42, 0.87, 60], [0.5, 1.04, 100]],
      },
    },
    w: {
      sun: [0.12, 0.17, 42], sky: [0.3, 0.68], horizon: 0.55,
      clouds: [[0.4, 0.24, 0.13]], drift: [0.28, 0.35, 0.11],
      far: [[0, 0.545], [0.4, 0.55], [0.72, 0.535], [1, 0.525]],
      crest: [[0, 0.65], [0.1, 0.61], [0.2, 0.6], [0.34, 0.64], [0.55, 0.71], [1, 0.76]],
      ground: [[0, 0.755], [0.4, 0.735], [0.7, 0.72], [1, 0.71]],
      front: [[0, 0.89], [0.35, 0.905], [0.7, 0.88], [1, 0.9]],
      relay: [0.85, 0.79, 1.7], mast: [0.66, 0.765, 1.36], tree: [0.13, 0.52], ferry: [0.34, 0.585],
      teacher: [0.605, 0.88, 0.53, 'l'], talk: [0.05, 0.2, 0.44, 0.54], figures: { operator: [0.735, 0.79, 86] },
      kites: [[0.4, 0.2, 90]],
      grass: [[0.2, 0.85, 1.4], [0.48, 0.83, 1.4], [0.93, 0.86, 1.4]],
      way: {
        main: [[0.805, 0.795, 48], [0.79, 0.825, 58], [0.68, 0.87, 80], [0.56, 0.95, 114], [0.5, 1.05, 170]],
      },
    },
  },
  ridge: {
    p: {
      sun: [0.5, 0.418, 33], sky: [0.3, 0.68], horizon: 0.445,
      clouds: [[0.7, 0.2, 0.34], [0.12, 0.35, 0.26]], drift: [0.13, 0.13, 0.24],
      far: [[0, 0.428], [0.1, 0.42], [0.24, 0.438], [0.34, 0.449]],
      rise: [[0.5, 0.54], [0.64, 0.478], [0.76, 0.415], [0.86, 0.384], [0.95, 0.386], [1, 0.395]],
      ground: [[0, 0.556], [0.3, 0.548], [0.65, 0.545], [1, 0.557]],
      front: [[0, 0.785], [0.35, 0.775], [0.7, 0.793], [1, 0.782]],
      tree: [0.055, 0.95], wall: [-0.02, 1.02, 33], break: [0.645, 0.6, 0.94], mast: [0.84, 0.27], relay: [0.945, 0.2],
      poles: [[0.355, 0.594, 0.92]],
      teacher: [0.24, 0.66, 0.36, 'r'], teachers: [[0.18, 0.66, 0.3, 'r'], [0.5, 0.668, 0.3, 'l'], [0.82, 0.66, 0.3, 'l']],
      figures: {}, kites: [[0.52, 0.255, 56], [0.76, 0.18, 50], [0.6, 0.12, 44], [0.3, 0.265, 40]],
      grass: [[0.08, 0.7, 1], [0.7, 0.73, 0.9], [0.94, 0.7, 1]],
      way: {
        rise: [[0.8, 0.55, 9], [0.88, 0.5, 6], [0.84, 0.45, 4.4], [0.92, 0.402, 3]],
        main: [[0.5, 0.6, 15], [0.42, 0.65, 21], [0.45, 0.71, 28], [0.49, 0.87, 58], [0.42, 1.04, 100]],
      },
    },
    w: {
      sun: [0.52, 0.5, 62], sky: [0.3, 0.7], horizon: 0.54,
      clouds: [[0.3, 0.2, 0.15], [0.68, 0.34, 0.14]], drift: [0.12, 0.17, 0.13],
      far: [[0, 0.51], [0.1, 0.5], [0.22, 0.525], [0.32, 0.546]],
      rise: [[0.58, 0.7], [0.68, 0.61], [0.78, 0.5], [0.87, 0.44], [0.95, 0.445], [1, 0.46]],
      ground: [[0, 0.71], [0.3, 0.7], [0.65, 0.697], [1, 0.715]],
      front: [[0, 0.89], [0.35, 0.872], [0.7, 0.895], [1, 0.885]],
      tree: [0.07, 2.35], wall: [-0.01, 1.01, 62], break: [0.33, 0.78, 1.72], mast: [0.87, 0.56], relay: [0.935, 0.42],
      poles: [[0.52, 0.765, 1.7]],
      teacher: [0.2, 0.88, 0.53, 'r'], teachers: [[0.2, 0.87, 0.45, 'r'], [0.46, 0.885, 0.45, 'l'], [0.68, 0.87, 0.45, 'l']],
      talk: [0.3, 0.7, 0.4, 0.27], figures: {},
      kites: [[0.62, 0.3, 116], [0.72, 0.17, 108], [0.5, 0.18, 98], [0.8, 0.29, 92], [0.4, 0.12, 88]],
      grass: [[0.12, 0.85, 1.4], [0.76, 0.86, 1.4], [0.97, 0.84, 1.4]],
      way: {
        rise: [[0.79, 0.7, 24], [0.86, 0.61, 15], [0.84, 0.53, 10], [0.91, 0.45, 7]],
        main: [[0.4, 0.77, 36], [0.47, 0.805, 52], [0.6, 0.85, 72], [0.57, 0.95, 114], [0.5, 1.05, 170]],
      },
    },
  },
  home: {
    p: {
      sun: [0.1, 0.222, 18], sky: [0.34, 0.75], horizon: 0.4,
      clouds: [[0.66, 0.345, 0.2]], drift: [0.05, 0.27, 0.18],
      far: [[0, 0.415], [0.3, 0.4], [0.7, 0.405], [1, 0.39]],
      rise: [[0.5, 0.42], [0.68, 0.35], [0.8, 0.312], [0.9, 0.3], [1, 0.305]],
      crest: [[0, 0.372], [0.1, 0.335], [0.22, 0.298], [0.34, 0.282], [0.48, 0.285], [0.6, 0.318], [0.78, 0.385], [1, 0.42]],
      terrace: [[0, 0.455], [0.25, 0.44], [0.5, 0.456], [0.75, 0.47], [1, 0.462]],
      middle: [[0, 0.5], [0.25, 0.505], [0.5, 0.535], [0.75, 0.575], [1, 0.58]],
      ground: [[0, 0.665], [0.4, 0.69], [0.7, 0.695], [1, 0.68]],
      front: [[0, 0.82], [0.4, 0.835], [0.7, 0.825], [1, 0.812]],
      shed: [0.215, 0.732, 0.76], gate: [0.79, 0.735, 0.88], hut: [0.715, 0.478, 0.66], tree: [0.37, 0.34], pole: [0.43, 0.42], wall: [0.06, 0.3, 8],
      mast: [0.885, 0.172], relay: [0.965, 0.13], fence: [0.02, 0.5, 8, 30],
      line: [0.04, 0.115, 0.76, 0.18], flags: [[0.69, 0.603, 52], [0.925, 0.598, 52]],
      figures: { kitemaker: [0.475, 0.728, 42], bellkeeper: [0.3, null, 30], forecaster: [0.44, null, 32], operator: [0.925, null, 20] },
      rest: [0.04, 0.825, 0.92, 0.16], grass: [[0.7, 0.8, 0.85], [0.12, 0.81, 0.85]],
      way: {
        crest: [[0.5, 0.462, 7], [0.36, 0.415, 5], [0.52, 0.37, 4], [0.42, 0.287, 2.8]],
        terrace: [[0.34, 0.53, 10], [0.44, 0.5, 8], [0.52, 0.485, 6.6]],
        middle: [[0.52, 0.71, 17], [0.38, 0.645, 13], [0.44, 0.585, 10], [0.33, 0.515, 7]],
        main: [[0.52, 0.688, 14], [0.56, 0.735, 19], [0.52, 0.77, 26], [0.44, 0.9, 54], [0.5, 1.04, 90]],
        up: [[0.275, 0.737, 12], [0.36, 0.762, 18], [0.5, 0.772, 20]],
      },
    },
    w: {
      sun: [0.09, 0.17, 38], sky: [0.34, 0.74], horizon: 0.48,
      clouds: [[0.965, 0.11, 0.09]], drift: [0.115, 0.345, 0.11],
      far: [[0, 0.5], [0.25, 0.475], [0.6, 0.485], [1, 0.465]],
      rise: [[0.56, 0.5], [0.7, 0.41], [0.8, 0.365], [0.9, 0.35], [1, 0.36]],
      crest: [[0, 0.56], [0.14, 0.505], [0.27, 0.42], [0.37, 0.35], [0.46, 0.325], [0.56, 0.34], [0.66, 0.395], [0.8, 0.465], [1, 0.52]],
      terrace: [[0, 0.62], [0.2, 0.6], [0.45, 0.545], [0.7, 0.53], [1, 0.565]],
      middle: [[0, 0.655], [0.25, 0.645], [0.5, 0.655], [0.75, 0.69], [1, 0.7]],
      ground: [[0, 0.745], [0.3, 0.77], [0.65, 0.785], [1, 0.765]],
      front: [[0, 0.915], [0.35, 0.93], [0.7, 0.915], [1, 0.9]],
      shed: [0.125, 0.845, 1.46], gate: [0.83, 0.85, 1.5], hut: [0.665, 0.575, 1.06], tree: [0.45, 0.72], pole: [0.5, 0.82], wall: [0.31, 0.43, 15],
      mast: [0.9, 0.46], relay: [0.955, 0.3], fence: [0.26, 0.56, 9, 58],
      line: [0.2, 0.05, 0.6, 0.27], flags: [[0.815, 0.645, 88], [0.94, 0.625, 88]],
      figures: { kitemaker: [0.25, 0.84, 82], bellkeeper: [0.41, null, 56], forecaster: [0.55, null, 58], operator: [0.85, null, 38] },
      rest: [0.32, 0.8, 0.36, 0.18], grass: [[0.67, 0.9, 1.3], [0.235, 0.955, 1.3], [0.96, 0.8, 1.2]],
      way: {
        crest: [[0.6, 0.545, 14], [0.5, 0.485, 11], [0.56, 0.42, 8], [0.49, 0.33, 6]],
        terrace: [[0.42, 0.665, 22], [0.52, 0.62, 16], [0.58, 0.585, 13]],
        middle: [[0.42, 0.8, 38], [0.46, 0.74, 28], [0.34, 0.69, 20], [0.39, 0.65, 15]],
        main: [[0.44, 0.775, 34], [0.47, 0.83, 48], [0.5, 1.05, 110]],
        up: [[0.165, 0.85, 38], [0.27, 0.875, 48], [0.475, 0.86, 50]],
      },
    },
  },
}

const box = (w, h, [x, y, bw, bh]) => ({ x: x * w, y: y * h, w: bw * w, h: bh * h })

// The room for what lies over the drawing.
function zones(w, h, wide, talk) {
  const short = h < 480
  const topY = wide ? (short ? 8 : 24) : 72
  const floor = h * (wide ? 0.755 : 0.555)
  const room = floor - topY
  const qh = Math.min(room, wide ? Math.max(room * 0.86, Math.min(room, 260)) : room, (w * (wide ? 0.42 : 0.86)) * 1.1)
  const qw = qh / 1.1
  const controls = wide
    ? { x: w * 0.24, y: h * 0.785, w: w * 0.52, h: h * 0.215 - (short ? 6 : 24) }
    : { x: 16, y: h * 0.67, w: w - 32, h: h * 0.33 - 16 }
  return {
    top: { x: 0, y: 0, w, h: wide && short ? 60 : 72 },
    quiet: { x: (w - qw) / 2, y: topY + (room - qh) / 2, w: qw, h: qh },
    controls,
    talk: wide ? box(w, h, talk ?? [0.55, 0.2, 0.41, 0.56]) : controls,
  }
}

const grow = (b, min) => {
  const w = Math.max(min, b.w), h = Math.max(min, b.h)
  return { x: b.x - (w - b.w) / 2, y: b.y - (h - b.h) / 2, w, h }
}

export function layoutFor(place, w, h) {
  const wide = w > h * 1.05
  const g = (G[place] ?? G.home)[wide ? 'w' : 'p']
  const S = wide ? Math.min(w / 1280, h / 800) : Math.min(w / 360, h / 640)
  const top = {}
  for (const k of ['far', 'crest', 'shelf', 'terrace', 'middle', 'rise', 'ground', 'front']) if (g[k]) top[k] = curve(g[k], w, h)
  const stand = (v, on) => v && { x: v[0] * w, y: v.length > 2 ? v[1] * h : top[on](v[0] * w) + 2 * S, s: v.at(-1) * S }
  const at = ([x, y, height, face]) => ({ x: x * w, y: y * h, height: height * h, face })

  const things = {
    shed: stand(g.shed), spars: stand(g.spars), bench: stand(g.bench), frame: stand(g.frame), gate: stand(g.gate),
    hut: stand(g.hut), screen: stand(g.screen), sock: stand(g.sock),
    farHut: stand(g.farHut, place === 'fence' ? 'terrace' : 'shelf'),
    tree: stand(g.tree, g.crest ? 'crest' : 'ground'), pole: stand(g.pole, 'crest'),
    mast: stand(g.mast, 'rise'), relay: stand(g.relay, 'rise'), windbreak: stand(g.break),
  }
  const out = {
    place, w, h, wide, S, ...zones(w, h, wide, g.talk),
    ground: top, points: g, things,
    sun: { x: g.sun[0] * w, y: g.sun[1] * h, r: g.sun[2] * S },
    clouds: g.clouds.map(([x, y, cw]) => ({ x: x * w, y: y * h, w: cw * w })),
    posts: g.posts?.map(([x, y, s]) => ({ x: x * w, y: y * h, s: s * S })),
    poles: (g.poles ?? []).map((v) => stand(v)),
    ferry: g.ferry && { x: g.ferry[0] * w, y: g.ferry[1] * h, s: S },
  }

  // anchors: where people stand and kites tie on
  const rows = { shed: ['terrace'], fence: ['terrace'], home: ['ground'] }
  const lineFor = { bellkeeper: place === 'home' ? 'middle' : 'terrace', forecaster: 'terrace', operator: 'rise', kitemaker: rows[place]?.[0] ?? 'ground' }
  out.teacher = g.teacher ? at(g.teacher) : null
  out.teachers = (g.teachers ?? (g.teacher ? [g.teacher] : [])).map(at)
  out.figures = Object.fromEntries(Object.entries(g.figures ?? {}).map(([who, [x, y, s]]) => [who, { x: x * w, y: y == null ? top[lineFor[who]](x * w) + 3 * S : y * h, height: s * S }]))
  const tieOn = { shed: () => pointAt(things.shed, SHED.tie), fence: () => pointAt(things.frame, [-FRAME.w / 2, -FRAME.h]), hut: () => pointAt(things.hut, HUT.tie), relay: () => pointAt(things.relay, RELAY.tie) }
  out.ties = place === 'home' ? GATE.ties.map((t) => pointAt(things.gate, t)) : tieOn[place] ? [tieOn[place]()] : out.poles.map((p) => pointAt(p, [0, -96]))
  out.kiteSpots = (g.kites ?? []).map(([x, y, s]) => ({ x: x * w, y: y * h, size: s * S }))

  if (place === 'home') {
    out.line = { box: box(w, h, g.line), foot: [things.pole.x, things.pole.y - 96 * things.pole.s] }
    out.flags = g.flags.map(([x, y, s]) => ({ x: x * w, y: y * h, size: s * S }))
    out.rest = box(w, h, g.rest)
    out.spots = homeSpots(out)
  }
  if (g.fence) {
    const [x0, x1, n, s] = g.fence, on = top[place === 'home' ? 'middle' : 'terrace']
    out.posts = Array.from({ length: n }, (_, i) => { const x = (x0 + ((x1 - x0) * i) / (n - 1)) * w; return { x, y: on(x) + s * S * 0.28, s: s * S * (1 - 0.18 * (i / (n - 1))) } })
  }
  out.life = lifeOf(out, g)
  return out
}

// The pressable parts of home. box is the drawn thing, at least 48 px each way; tag is where its label sits.
function homeSpots(l) {
  const { things: t, S, w, h, wide } = l
  const plans = grow(boxAt(t.shed, SHED.plans), 48), door = grow(boxAt(t.shed, SHED.door), 48)
  const board = boxAt(t.hut, HUT.board), chart = boxAt(t.hut, HUT.chart)
  const flag = (f) => grow({ x: f.x - f.size * 0.42, y: f.y - f.size * 0.5, w: f.size * 0.84, h: f.size * 1.5 }, 48)
  const lineBox = l.line.box
  const edge = 5, row = t.shed.y + 7 * S, under = t.hut.y + (wide ? 5 : -9) * S
  const mastTop = pointAt(t.mast, MAST.lamp).y - 6
  // Labels in pairs hang either side of one upright line, so they cannot meet however long the words are.
  const pair = (mid, y) => [{ x: mid - 2, y, align: 'right', max: mid - 2 - edge }, { x: mid + 2, y, align: 'left', max: w - edge - mid - 2 }]
  const [boardTag, wallTag] = pair(t.hut.x, under)
  const [calmTag, livelyTag] = pair(Math.min(t.gate.x, w - edge - 92), row)
  return {
    door: { box: door, tag: { x: door.x + door.w / 2 - (wide ? 0 : 14 * S), y: row, align: 'center' }, starts: true },
    list: { box: plans, tag: { x: plans.x, y: plans.y + plans.h + 3 * S, align: 'left', max: door.x - plans.x - 2 } },
    calm: { box: flag(l.flags[0]), tag: calmTag, starts: true },
    lively: { box: flag(l.flags[1]), tag: livelyTag, starts: true },
    board: { box: grow({ x: board.x - 6 * S, y: board.y - 8 * S, w: board.w + 10 * S, h: board.h + 24 * S }, 48), tag: boardTag },
    wall: { box: grow({ x: chart.x - 4 * S, y: chart.y - 8 * S, w: chart.w + 10 * S, h: chart.h + 24 * S }, 48), tag: wallTag },
    line: { box: { x: lineBox.x + lineBox.w * (wide ? 0.1 : 0.02), y: lineBox.y, w: lineBox.w * 0.78, h: l.line.foot[1] - lineBox.y + 10 * S }, tag: wide ? { x: l.line.foot[0], y: l.line.foot[1] + 92 * S, align: 'center' } : { x: 0.045 * w, y: h * 0.352, align: 'left' } },
    mast: { box: grow({ x: t.mast.x - 22 * S, y: mastTop, w: 44 * S, h: t.mast.y - mastTop + 4 }, 48), tag: wide ? { x: Math.min(t.mast.x, w - 80), y: t.mast.y + 3 * S, align: 'center' } : { x: w - edge, y: mastTop - 2, align: 'right', above: true } },
  }
}

// The small moving parts: what they are and where. The page's motion layer draws them.
function lifeOf(l, g) {
  const out = []
  const d = g.drift
  if (d) out.push({ kind: 'cloud', x: d[0] * l.w, y: d[1] * l.h, w: d[2] * l.w })
  for (const [i, [x, y, s]] of (g.grass ?? []).entries()) out.push({ kind: 'grass', x: x * l.w, y: y * l.h, s: s * l.S, i })
  if (l.things.frame) for (const [i, [x, r]] of FRAME.bells.entries()) {
    const p = pointAt(l.things.frame, [x, FRAME.beam + FRAME.hang])
    out.push({ kind: 'tongue', x: p.x, y: p.y, r: r * l.things.frame.s, i })
  }
  if (l.things.hut) out.push({ kind: 'cups', ...pointAt(l.things.hut, HUT.hub), s: l.things.hut.s })
  if (l.place === 'relay') out.push({ kind: 'lamp', ...pointAt(l.things.mast, MAST.lamp), s: l.things.mast.s })
  if (l.ferry) out.push({ kind: 'ferry', ...l.ferry })
  return out
}

export const overlaps = (a, b, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad

// Where a moving part can be seen, so that nothing near the live kite moves during a breath.
export function lifeBox(m) {
  if (m.kind === 'cloud') return { x: m.x - m.w * 0.7, y: m.y - m.w * 0.3, w: m.w * 1.4, h: m.w * 0.6 }
  if (m.kind === 'tongue') return { x: m.x - m.r, y: m.y, w: m.r * 2, h: m.r * 2.6 }
  const s = m.s ?? 1
  return { x: m.x - 20 * s, y: m.y - 20 * s, w: 40 * s, h: 24 * s }
}

