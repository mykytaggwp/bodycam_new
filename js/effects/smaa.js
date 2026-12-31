// SMAA 1x: сглаживание готовой картинки по найденным ступенькам. Шейдеры из three.js (MIT), таблицы площадей из SMAA v2.8 (MIT).
import * as THREE from 'three';
import { SMAAEdgesShader, SMAAWeightsShader, SMAABlendShader } from '../../vendor/SMAAShader.js';
import { file } from '../files.js';

async function table(url, near) {
  const bmp = await createImageBitmap(new Blob([await file(url)], { type: 'image/png' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new THREE.Texture(bmp); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = near ? THREE.NearestFilter : THREE.LinearFilter; t.needsUpdate = true; return t;
}
export class SMAA {
  constructor() {
    const T = { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.edges = new THREE.WebGLRenderTarget(4, 4, T); this.weights = new THREE.WebGLRenderTarget(4, 4, T);
    const M = (s, d = {}) => new THREE.ShaderMaterial({ defines: { ...s.defines, ...d }, uniforms: THREE.UniformsUtils.clone(s.uniforms), vertexShader: s.vertexShader, fragmentShader: s.fragmentShader, depthTest: false, depthWrite: false });
    this.mE = M(SMAAEdgesShader, { SMAA_THRESHOLD: '0.05' }); this.mW = M(SMAAWeightsShader); this.mB = M(SMAABlendShader); this.mW.uniforms.tDiffuse.value = this.edges.texture; this.mB.uniforms.tDiffuse.value = this.weights.texture; this.ready = false;
    Promise.all([table('tex/smaa_area.png'), table('tex/smaa_search.png', true)]).then(([a, s]) => { this.mW.uniforms.tArea.value = a; this.mW.uniforms.tSearch.value = s; this.ready = true; }).catch(e => console.warn('SMAA недоступно', e));
  }
  setSize(w, h) { this.edges.setSize(w, h); this.weights.setSize(w, h); for (const m of [this.mE, this.mW, this.mB]) m.uniforms.resolution.value.set(1 / w, 1 / h); }
  render(post, src, dst) { const r = post.renderer; this.mE.uniforms.tDiffuse.value = this.mB.uniforms.tColor.value = src.texture; for (const [m, t] of [[this.mE, this.edges], [this.mW, this.weights]]) { r.setRenderTarget(t); r.clear(); post._pass(m, t); } post._pass(this.mB, dst); }
}
