export type ModelViewerMessage =
  | { type: 'loaded' }
  | { type: 'drag'; active: boolean }
  | { type: 'error'; code: 'webgl' | 'model' | 'render' };

function scriptJson(value: unknown) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/** Parses a WebView message, accepting only this session's known shapes. */
export function parseModelViewerMessage(
  data: string,
  session: string,
): ModelViewerMessage | undefined {
  let value: unknown;
  try {
    value = JSON.parse(data);
  } catch {
    return;
  }
  if (!value || typeof value !== 'object') return;
  const m = value as Record<string, unknown>;
  if (m.version !== 1 || m.session !== session) return;
  if (m.type === 'loaded') return { type: 'loaded' };
  if (m.type === 'drag' && typeof m.active === 'boolean') return { type: 'drag', active: m.active };
  if (m.type === 'error' && (m.code === 'webgl' || m.code === 'model' || m.code === 'render'))
    return { type: 'error', code: m.code };
}

/**
 * A self-contained page that renders a baked GLB with three.js. The model's
 * light is baked into emissive textures, so the scene has no lights; an
 * environment map adds the view-dependent reflections that cannot be baked.
 * Rendering is on demand: frames are drawn only while the view is moving.
 */
export function modelDocument({
  glbBase64,
  session,
  viewDirection,
}: {
  glbBase64: string;
  session: string;
  /** Unit vector from the model toward the opening camera, glTF Y-up. */
  viewDirection: readonly [number, number, number];
}) {
  // Loaded only when a model is shown, never during ordinary map use.
  const renderer = require('../../assets/model-viewer/renderer.json');
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; img-src blob: data:; connect-src blob: data:; style-src 'unsafe-inline'">
<style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent;touch-action:none;-webkit-user-select:none;user-select:none}canvas{display:block;width:100%;height:100%;outline:none}</style>
</head><body>
<script>${renderer.js.replace(/<\/script/gi, '<\\/script')}</script>
<script>
(function(){
  'use strict';
  const session=${scriptJson(session)}, direction=${scriptJson(viewDirection)};
  const dracoSource=${scriptJson(renderer.draco)};
  const glbBase64=${scriptJson(glbBase64)};
  const {THREE,OrbitControls,RoomEnvironment,DRACOLoader,GLTFLoader}=window.ModelRenderer;
  let disposed=false, renderer, frame=0, idleFrames=0;
  const send=(type,extra)=>{if(!disposed&&window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify({version:1,session,type,...extra}));};
  const fail=(code)=>{send('error',{code});dispose();};
  window.onerror=()=>{fail('render');return true;};
  window.addEventListener('unhandledrejection',()=>fail('render'));
  function dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);if(renderer){renderer.dispose();renderer.forceContextLoss();}}
  window.addEventListener('pagehide',dispose);
  try{
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
  }catch(e){fail('webgl');return;}
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,3));
  renderer.setSize(innerWidth,innerHeight);
  renderer.setClearColor(0x000000,0);
  // Baked textures are already display-referred (AgX applied in Blender).
  renderer.toneMapping=THREE.NoToneMapping;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost',(e)=>{e.preventDefault();fail('render');});

  const scene=new THREE.Scene();
  const pmrem=new THREE.PMREMGenerator(renderer);
  scene.environment=pmrem.fromScene(new RoomEnvironment(),0.04).texture;
  pmrem.dispose();
  const camera=new THREE.PerspectiveCamera(30,innerWidth/innerHeight,0.05,200);
  const controls=new OrbitControls(camera,renderer.domElement);
  Object.assign(controls,{enableDamping:true,dampingFactor:0.12,enablePan:false,rotateSpeed:0.9,zoomSpeed:0.8,minPolarAngle:0.12,maxPolarAngle:Math.PI/2-0.03});

  function draw(){
    frame=0;
    const moved=controls.update();
    renderer.render(scene,camera);
    idleFrames=moved?0:idleFrames+1;
    // Keep drawing while damping settles, then stop until the next gesture.
    if(idleFrames<3)frame=requestAnimationFrame(draw);
  }
  const wake=()=>{idleFrames=0;if(!frame&&!disposed)frame=requestAnimationFrame(draw);};
  controls.addEventListener('change',wake);
  controls.addEventListener('start',()=>{send('drag',{active:true});wake();});
  controls.addEventListener('end',()=>send('drag',{active:false}));
  // Screen-reader adjustable actions turn the model about the vertical axis.
  window.rotateModel=(degrees)=>{
    const offset=camera.position.clone().sub(controls.target);
    offset.applyAxisAngle(new THREE.Vector3(0,1,0),THREE.MathUtils.degToRad(degrees));
    camera.position.copy(controls.target).add(offset);
    wake();
  };
  addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);wake();});

  const draco=new DRACOLoader();
  draco.decoderConfig={type:'js'};
  draco.setDecoderPath('inline/');
  // Serve the bundled decoder instead of fetching it; the page has no network access.
  draco._loadLibrary=(url)=>url.endsWith('draco_decoder.js')?Promise.resolve(dracoSource):Promise.reject(new Error('Unbundled Draco library'));
  const loader=new GLTFLoader().setDRACOLoader(draco);
  const raw=atob(glbBase64), bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  loader.parse(bytes.buffer,'',(gltf)=>{
    if(disposed)return;
    draco.dispose();
    const model=gltf.scene;
    model.traverse((o)=>{if(o.isMesh){o.material.envMapIntensity=0.55;o.material.needsUpdate=true;}});
    scene.add(model);
    const sphere=new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere());
    const fit=sphere.radius/Math.sin(THREE.MathUtils.degToRad(camera.fov/2))*Math.max(1,1.25/camera.aspect)*0.92;
    controls.target.copy(sphere.center);
    camera.position.copy(sphere.center).addScaledVector(new THREE.Vector3(...direction).normalize(),fit);
    controls.minDistance=fit*0.45;
    controls.maxDistance=fit*1.6;
    camera.near=fit/50;camera.far=fit*4;camera.updateProjectionMatrix();
    controls.update();
    renderer.render(scene,camera);
    // Not deferred to requestAnimationFrame: WebKit can pause frames for a page
    // that isn't visible yet, and the app reveals the view only after this message.
    send('loaded');
  },()=>fail('model'));
}());
</script></body></html>`;
}
