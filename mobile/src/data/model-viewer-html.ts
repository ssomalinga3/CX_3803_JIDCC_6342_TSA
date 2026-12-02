export type ModelViewerMessage =
  | { type: 'ready' }
  | { type: 'loaded' }
  | { type: 'drag'; active: boolean }
  | { type: 'error'; code: 'webgl' | 'model' | 'render' };

/** The baked scene's area lights and sky, glTF Y-up, radiance relative to the brightest light. */
export type ModelEnvironment = {
  lights: readonly {
    position: readonly number[];
    /** The way the light faces (area lights emit along it). */
    direction: readonly number[];
    up: readonly number[];
    size: readonly number[];
    disk: boolean;
    radiance: readonly number[];
  }[];
  sky: readonly number[];
};

/**
 * Where the model sits in its poster, as shares of the poster's width and
 * height: the size of its visible outline and that outline's centre (from the
 * top left). The 3D view opens framed the same way, so the handover from the
 * poster is seamless.
 */
export type PosterFraming = {
  fill: readonly number[];
  center: readonly number[];
  /** Set when the poster camera is orthographic; the view then uses a narrow lens. */
  orthoScale?: number | null;
};

/** Scales the scene lights' reflections on the baked specular colour. */
const REFLECTION_STRENGTH = 1;

function scriptJson(value: unknown) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/** Base64 characters per injected chunk; a multiple of 4 so each chunk decodes alone. */
export const MODEL_CHUNK_CHARS = 512 * 1024;

/**
 * Scripts that hand a base64 asset to the page in chunks, once it reports
 * 'ready'. Model data is never inlined in the document: Android's WebView
 * loads inline HTML of several megabytes as an empty page.
 */
export function modelChunkScripts(name: string, base64: string) {
  const count = Math.max(1, Math.ceil(base64.length / MODEL_CHUNK_CHARS));
  return Array.from({ length: count }, (_, i) => {
    const chunk = base64.slice(i * MODEL_CHUNK_CHARS, (i + 1) * MODEL_CHUNK_CHARS);
    return `window.modelChunk&&window.modelChunk(${scriptJson(name)},${scriptJson(chunk)},${i === count - 1});true;`;
  });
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
  if (m.type === 'ready') return { type: 'ready' };
  if (m.type === 'loaded') return { type: 'loaded' };
  if (m.type === 'drag' && typeof m.active === 'boolean') return { type: 'drag', active: m.active };
  if (m.type === 'error' && (m.code === 'webgl' || m.code === 'model' || m.code === 'render'))
    return { type: 'error', code: m.code };
}

/**
 * A self-contained page that renders a baked GLB with three.js. The model's
 * soft light and shadows are baked into emissive textures, so the scene has no
 * lights. Reflections that shift with the view come from an environment map of
 * the baked scene's own area lights, tinted by the baked specular colour and
 * kept out of crevices by the baked occlusion, so metal glints as it turns.
 * Rendering is on demand: frames are drawn only while the view is moving.
 */
export function modelDocument({
  session,
  viewDirection,
  environment,
  framing,
  water,
}: {
  session: string;
  /** Unit vector from the model toward the opening camera, glTF Y-up. */
  viewDirection: readonly [number, number, number];
  /** Lights to reflect; a neutral studio environment when absent. */
  environment?: ModelEnvironment;
  /** Opening framing to match the poster; a fitted bounding sphere when absent. */
  framing?: PosterFraming;
  /**
   * Animated water: a GLB whose meshes carry morph targets sampled evenly
   * through a loop of `duration` seconds (see tools/model-orbit/bake_model.py),
   * injected as the `water` asset after `model`.
   */
  water?: { duration: number; startTime?: number };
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
  const environment=${scriptJson(environment ?? null)}, reflection=${REFLECTION_STRENGTH};
  const framing=${scriptJson(framing ?? null)};
  const water=${scriptJson(water ?? null)};
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dracoSource=${scriptJson(renderer.draco)};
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
  // A room of the baked scene's area lights, as emissive panels around the model.
  function lightRoom(){
    const room=new THREE.Scene();
    room.background=new THREE.Color(...environment.sky);
    const plane=new THREE.PlaneGeometry(1,1), disk=new THREE.CircleGeometry(0.5,32);
    for(const l of environment.lights){
      const panel=new THREE.Mesh(l.disk?disk:plane,new THREE.MeshBasicMaterial({color:new THREE.Color(...l.radiance),side:THREE.DoubleSide}));
      panel.position.set(...l.position);
      panel.scale.set(l.size[0],l.size[1],1);
      panel.up.set(...l.up);
      panel.lookAt(panel.position.clone().add(new THREE.Vector3(...l.direction)));
      room.add(panel);
    }
    return room;
  }
  // A long lens stands in for an orthographic poster camera, so their shapes match.
  const camera=new THREE.PerspectiveCamera(framing&&framing.orthoScale?10:30,innerWidth/innerHeight,0.05,200);
  const controls=new OrbitControls(camera,renderer.domElement);
  Object.assign(controls,{enableDamping:true,dampingFactor:0.12,enablePan:false,rotateSpeed:0.9,zoomSpeed:0.8,minPolarAngle:0.12,maxPolarAngle:Math.PI/2-0.03});

  // At most one frame is ever queued. controls.update() fires 'change' (and so
  // wake) inside draw; scheduling unconditionally there as well used to queue
  // two frames per frame, multiplying renders per refresh and stuttering.
  const schedule=()=>{if(!frame&&!disposed)frame=requestAnimationFrame(draw);};
  function draw(){
    frame=0;
    const moved=controls.update();
    if(flowing())animateWater(performance.now()/1000-started+(water.startTime||0));
    renderer.render(scene,camera);
    idleFrames=moved?0:idleFrames+1;
    // Keep drawing while damping settles, then stop until the next gesture,
    // unless water is flowing (paused while the page is hidden).
    if(idleFrames<3||flowing())schedule();
  }
  // Water plays continuously unless the visitor asked for reduced motion.
  let waterMeshes=[], ripple=null, started=0;
  const flowing=()=>waterMeshes.length>0&&!reduceMotion&&!document.hidden;
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
  // Cross-fades the two morph targets either side of time t, looping.
  function animateWater(t){
    const phase=(t/water.duration)%1;
    for(const mesh of waterMeshes){
      const w=mesh.morphTargetInfluences, n=w.length, p=phase*n, i=Math.floor(p)%n, f=p-Math.floor(p);
      w.fill(0);w[i]=1-f;w[(i+1)%n]+=f;
    }
    if(ripple)ripple.offset.set(t*0.03,t*0.017);
  }
  // A tiling ripple normal map from a few crossing waves, generated once.
  function rippleTexture(){
    const n=128, d=new Uint8Array(n*n*4), waves=[[1,2,0.3],[3,1,1.7],[2,5,4.1],[5,3,2.2],[4,-3,0.9]];
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      let dx=0,dy=0;
      for(const [a,b,ph] of waves){const c=Math.cos(2*Math.PI*(a*x+b*y)/n+ph)/Math.hypot(a,b);dx+=c*a;dy+=c*b;}
      const l=Math.hypot(dx*0.35,dy*0.35,1), i=(y*n+x)*4;
      d[i]=(-dx*0.35/l*0.5+0.5)*255;d[i+1]=(-dy*0.35/l*0.5+0.5)*255;d[i+2]=(1/l*0.5+0.5)*255;d[i+3]=255;
    }
    const t=new THREE.DataTexture(d,n,n);
    t.wrapS=t.wrapT=THREE.RepeatWrapping;t.needsUpdate=true;
    return t;
  }
  // Glossy water reflecting the scene lights. Its opacity follows its live
  // depth above the baked ground height (_ground): thin sheets show the ground
  // through them, as in the render, and deeper water reads dark. Spray and
  // air beads are paler.
  function fadeByDepth(material){
    material.onBeforeCompile=(shader)=>{
      shader.vertexShader='attribute float _ground;\\nvarying float vDepth;\\n'+shader.vertexShader
        .replace('#include <morphtarget_vertex>','#include <morphtarget_vertex>\\nvDepth=transformed.y-_ground;');
      shader.fragmentShader='varying float vDepth;\\n'+shader.fragmentShader
        .replace('#include <color_fragment>','#include <color_fragment>\\ndiffuseColor.a*=smoothstep(0.003,0.06,vDepth);');
    };
  }
  function addWater(gltf){
    ripple=rippleTexture();
    gltf.scene.traverse((o)=>{
      if(!o.isMesh||!o.morphTargetInfluences)return;
      const g=o.geometry, pos=g.attributes.position, uv=new Float32Array(pos.count*2);
      for(let i=0;i<pos.count;i++){uv[i*2]=pos.getX(i)*1.4;uv[i*2+1]=pos.getZ(i)*1.4;}
      g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
      const beads=/bead|droplet|spray/i.test(o.name), stream=/outlet|stream/i.test(o.name);
      o.material=new THREE.MeshStandardMaterial({
        color:beads?0xf4f8fa:stream?0xc9dce6:0x86bcd8, emissive:beads||stream?0x000000:0x2a5068, roughness:beads?0.3:0.06, metalness:0,
        transparent:true, opacity:beads?0.7:stream?0.75:0.9, depthWrite:false,
        // The source water's faces point down in places; Cycles draws both sides.
        side:THREE.DoubleSide,
        normalMap:beads?null:ripple, normalScale:new THREE.Vector2(0.15,0.15),
        envMapIntensity:beads?0.6:stream?1.6:0.9,
      });
      // Only standing water (pool, basin) moves purely vertically over its ground.
      if(g.attributes._ground&&/pool|basin/i.test(o.name))fadeByDepth(o.material);
      o.renderOrder=1;
      waterMeshes.push(o);
    });
    scene.add(gltf.scene);
    animateWater(water.startTime||0); // the moment the poster shows
  }
  const wake=()=>{idleFrames=0;schedule();};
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

  // Moves and distances the camera (along the same direction) until the model's
  // on-screen outline has the poster's size and centre. Perspective makes size
  // depend on distance, so a few passes converge.
  function frameLikePoster(model){
    const points=[], v=new THREE.Vector3();
    model.updateMatrixWorld(true);
    model.traverse((o)=>{
      if(!o.isMesh)return;
      const p=o.geometry.attributes.position, step=Math.max(1,Math.floor(p.count/5000));
      for(let i=0;i<p.count;i+=step)points.push(new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld));
    });
    const want=[framing.center[0]*2-1,1-framing.center[1]*2];
    for(let pass=0;pass<4;pass++){
      camera.lookAt(controls.target);camera.updateMatrixWorld();
      let x0=1/0,x1=-1/0,y0=1/0,y1=-1/0;
      for(const p of points){v.copy(p).project(camera);x0=Math.min(x0,v.x);x1=Math.max(x1,v.x);y0=Math.min(y0,v.y);y1=Math.max(y1,v.y);}
      const depth=controls.target.clone().project(camera).z;
      const shift=new THREE.Vector3((x0+x1)/2,(y0+y1)/2,depth).unproject(camera).sub(new THREE.Vector3(want[0],want[1],depth).unproject(camera));
      controls.target.add(shift);camera.position.add(shift);
      const scale=Math.max((x1-x0)/2/framing.fill[0],(y1-y0)/2/framing.fill[1]);
      camera.position.sub(controls.target).multiplyScalar(scale).add(controls.target);
    }
  }

  const draco=new DRACOLoader();
  draco.decoderConfig={type:'js'};
  draco.setDecoderPath('inline/');
  // Serve the bundled decoder instead of fetching it; the page has no network access.
  draco._loadLibrary=(url)=>url.endsWith('draco_decoder.js')?Promise.resolve(dracoSource):Promise.reject(new Error('Unbundled Draco library'));
  const loader=new GLTFLoader().setDRACOLoader(draco);
  // The app injects each GLB as base64 chunks after 'ready' (see modelChunkScripts).
  const incoming={};
  function receive(name){return new Promise((resolve)=>{incoming[name]={parts:[],resolve};});}
  window.modelChunk=(name,chunk,done)=>{
    const asset=incoming[name];
    if(!asset||disposed)return;
    const raw=atob(chunk), bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    asset.parts.push(bytes);
    if(!done)return;
    delete incoming[name];
    const all=new Uint8Array(asset.parts.reduce((n,p)=>n+p.length,0));
    asset.parts.reduce((at,p)=>{all.set(p,at);return at+p.length;},0);
    asset.resolve(all.buffer);
  };
  const modelData=receive('model'), waterData=water&&receive('water');
  send('ready');
  modelData.then((buffer)=>loader.parse(buffer,'',(gltf)=>{
    if(disposed)return;
    draco.dispose();
    const model=gltf.scene;
    scene.add(model);
    const sphere=new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere());
    const pmrem=new THREE.PMREMGenerator(renderer);
    scene.environment=(environment
      ?pmrem.fromScene(lightRoom(),0,0.1,sphere.radius*20,{position:sphere.center})
      :pmrem.fromScene(new RoomEnvironment(),0.04)).texture;
    pmrem.dispose();
    model.traverse((o)=>{if(o.isMesh){o.material.envMapIntensity=environment?reflection:0.25;o.material.needsUpdate=true;}});
    let fit=sphere.radius/Math.sin(THREE.MathUtils.degToRad(camera.fov/2))*Math.max(1,1.25/camera.aspect)*0.92;
    controls.target.copy(sphere.center);
    camera.position.copy(sphere.center).addScaledVector(new THREE.Vector3(...direction).normalize(),fit);
    if(framing){frameLikePoster(model);fit=camera.position.distanceTo(controls.target);}
    controls.minDistance=fit*0.45;
    controls.maxDistance=fit*1.6;
    camera.near=fit/50;camera.far=fit*4;camera.updateProjectionMatrix();
    controls.update();
    const reveal=()=>{
      if(disposed)return;
      started=performance.now()/1000;
      renderer.render(scene,camera);
      // Not deferred to requestAnimationFrame: WebKit can pause frames for a page
      // that isn't visible yet, and the app reveals the view only after this message.
      send('loaded');
      if(flowing())schedule();
    };
    if(!waterData)return reveal();
    waterData.then((buffer)=>new GLTFLoader().parse(buffer,'',(g)=>{if(!disposed){addWater(g);reveal();}},()=>fail('model')));
  },()=>fail('model')));
}());
</script></body></html>`;
}
