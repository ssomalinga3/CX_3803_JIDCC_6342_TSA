// Bundled by package-model-renderer.mjs into assets/model-viewer/renderer.json
// and run inside the model viewer WebView as a classic script.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

globalThis.ModelRenderer = { THREE, OrbitControls, RoomEnvironment, DRACOLoader, GLTFLoader };
