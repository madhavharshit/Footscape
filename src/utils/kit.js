// Shared 72 × 64 silhouette for the interactive SVG and the exported canvas.
const body = [[25,3],[29,5],[36,6],[43,5],[47,3],[59,8],[62,11],[70,25],[58,32],[53,25],[53,58],[51,60],[21,60],[19,58],[19,25],[14,32],[2,25],[10,11],[13,8]];
const shoulder = [[12,10],[25,4],[26,7],[15,12],[8,20]];
const side = [[18,17],[23,26],[24,56],[19,58],[19,25],[14,32],[12,31],[18,21]];
const trim = [[2,25],[14,32],[16,29],[4,22]];
const mirror = points => points.map(([x,y]) => [72-x,y]);
const layers = [
  [null, body],
  ['#ffffff55', shoulder], ['#ffffff55', mirror(shoulder)],
  ['#081c2830', side], ['#081c2830', mirror(side)],
  ['#071e28bc', trim], ['#071e28bc', mirror(trim)],
  ['#071e28cc', [[25,3],[29,5],[36,6],[43,5],[47,3],[45,9],[36,15],[27,9]]],
  ['#ffffff55', [[27,9],[36,15],[45,9],[43,12],[36,17],[29,12]]],
  ['#061e291e', [[19,55],[36,57],[53,55],[53,58],[51,60],[21,60],[19,58]]],
];
const captainLayers = [...layers,
  ['#412a10', [[54,24],[66,17],[69,23],[57,30]]],
  ['#ffdc55', [[55,25],[66,19],[68,22],[57,28]]],
];

export const kitLayers = captain => captain ? captainLayers : layers;
