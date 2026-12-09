import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { CSS3DObject, CSS3DRenderer } from "three/addons/renderers/CSS3DRenderer.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { FXAAShader } from "three/addons/shaders/FXAAShader.js";

const MODEL_URL = "assets/web/lil-guys-room.glb";
const DIE_MODEL_URL = "assets/web/roll-die.glb";
const CONFIG_URL = "assets/web/scene-config.json";
const TRANSITION_DURATION = 2200;
const TABLE_OBJECT_NAME = "coffee_table";
const MATCH_CAMERA_FOV = 48;

function vectorFrom(values) {
  return new THREE.Vector3(values[0], values[1], values[2]);
}

function findAncestor(object, name) {
  for (let current = object; current; current = current.parent) {
    if (current.name === name) {
      return current;
    }
  }
  return null;
}

function createToonMaterial(material, gradientMap) {
  const parameters = {
    color: material.color?.clone(),
    map: material.map ?? null,
    gradientMap,
    lightMap: material.lightMap ?? null,
    lightMapIntensity: material.lightMapIntensity,
    aoMap: material.aoMap ?? null,
    aoMapIntensity: material.aoMapIntensity,
    emissive: material.emissive?.clone(),
    emissiveMap: material.emissiveMap ?? null,
    emissiveIntensity: material.emissiveIntensity,
    bumpMap: material.bumpMap ?? null,
    bumpScale: material.bumpScale,
    normalMap: material.normalMap ?? null,
    normalMapType: material.normalMapType,
    normalScale: material.normalScale?.clone(),
    displacementMap: material.displacementMap ?? null,
    displacementScale: material.displacementScale,
    displacementBias: material.displacementBias,
    alphaMap: material.alphaMap ?? null,
    alphaTest: material.alphaTest,
    side: material.side,
    transparent: material.transparent,
    opacity: material.opacity,
    vertexColors: material.vertexColors,
    depthTest: material.depthTest,
    depthWrite: material.depthWrite
  };
  for (const [key, value] of Object.entries(parameters)) {
    if (value === undefined) {
      delete parameters[key];
    }
  }
  const toonMaterial = new THREE.MeshToonMaterial(parameters);
  toonMaterial.name = material.name;
  toonMaterial.toneMapped = material.toneMapped;
  toonMaterial.fog = material.fog;
  toonMaterial.wireframe = material.wireframe;
  return toonMaterial;
}

export async function createSceneView(onEnter) {
  const host = document.getElementById("scene-host");
  const setup = document.getElementById("setup");
  const match = document.getElementById("match");
  const rollButton = document.getElementById("roll-dice");
  const entryCard = document.querySelector(".entry-card");
  if (!host || !setup || !match || !rollButton || !entryCard) {
    throw new Error("The tabletop scene elements are missing.");
  }
  setup.classList.add("screen-facing-setup");
  entryCard.addEventListener("submit", (event) => event.preventDefault());

  const [configResponse, gltf, dieGltf] = await Promise.all([
    fetch(CONFIG_URL),
    new GLTFLoader().loadAsync(MODEL_URL),
    new GLTFLoader().loadAsync(DIE_MODEL_URL)
  ]);
  if (!configResponse.ok) {
    throw new Error(`Could not load ${CONFIG_URL} (HTTP ${configResponse.status}).`);
  }
  const config = await configResponse.json();
  if (!config.board || !config.lighting || !config.camera ||
      !Array.isArray(config.lighting.lampPosition) || config.lighting.lampPosition.length !== 3 ||
      !Array.isArray(config.board.axes) ||
      !Array.isArray(config.camera.startRotation) || config.camera.startRotation.length !== 4 ||
      !Array.isArray(config.camera.destinationUp) || config.camera.destinationUp.length !== 3) {
    throw new Error("The exported scene configuration is incomplete.");
  }

  const toonGradientMap = new THREE.DataTexture(
    new Uint8Array([
      42, 42, 42, 255,
      100, 100, 100, 255,
      174, 174, 174, 255,
      255, 255, 255, 255
    ]),
    4,
    1,
    THREE.RGBAFormat
  );
  toonGradientMap.minFilter = THREE.NearestFilter;
  toonGradientMap.magFilter = THREE.NearestFilter;
  toonGradientMap.generateMipmaps = false;
  toonGradientMap.colorSpace = THREE.NoColorSpace;
  toonGradientMap.needsUpdate = true;
  const toonMaterialCache = new WeakMap();
  const toonMaterials = new Set();
  const applyToonMaterials = (root) => {
    root.traverse((object) => {
      if (!object.isMesh) {
        return;
      }
      const convertMaterial = (material) => {
        if (!toonMaterialCache.has(material)) {
          const toonMaterial = createToonMaterial(material, toonGradientMap);
          toonMaterialCache.set(material, toonMaterial);
          toonMaterials.add(toonMaterial);
        }
        return toonMaterialCache.get(material);
      };
      object.material = Array.isArray(object.material)
        ? object.material.map(convertMaterial)
        : convertMaterial(object.material);
    });
  };
  applyToonMaterials(gltf.scene);
  applyToonMaterials(dieGltf.scene);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#283136");
  scene.add(gltf.scene);
  scene.add(new THREE.HemisphereLight(0xffe6cc, 0x59432f, 0.8));
  const lampLight = new THREE.PointLight(0xffd1a1, 80, 30, 2);
  lampLight.position.copy(vectorFrom(config.lighting.lampPosition));
  lampLight.castShadow = true;
  lampLight.shadow.mapSize.set(1024, 1024);
  lampLight.shadow.camera.near = 0.1;
  lampLight.shadow.camera.far = 36;
  lampLight.shadow.bias = -0.00015;
  lampLight.shadow.normalBias = 0.025;
  lampLight.shadow.radius = 4;
  scene.add(lampLight);
  gltf.scene.traverse((object) => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });

  const dieOverlayScene = new THREE.Scene();
  dieOverlayScene.add(new THREE.HemisphereLight(0xffe6cc, 0x806344, 2.0));
  const dieKeyLight = new THREE.DirectionalLight(0xffd9b2, 0.65);
  dieKeyLight.position.set(-3, 5, 8);
  dieOverlayScene.add(dieKeyLight);
  const dieAsset = dieGltf.scene;
  dieAsset.rotation.set(-0.45, 0.6, 0.12);
  const dieBounds = new THREE.Box3().setFromObject(dieAsset);
  const dieDimensions = dieBounds.getSize(new THREE.Vector3());
  const dieModelSize = Math.max(dieDimensions.x, dieDimensions.y, dieDimensions.z);
  if (!dieModelSize) {
    throw new Error("The exported die model has no visible geometry.");
  }
  dieAsset.position.sub(dieBounds.getCenter(new THREE.Vector3()));
  const dieModel = new THREE.Group();
  dieModel.add(dieAsset);
  dieOverlayScene.add(dieModel);

  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 160);
  const cameraStartFov = camera.fov;
  const cameraStart = vectorFrom(config.camera.start);
  const cameraDestination = vectorFrom(config.camera.destination);
  const boardTarget = vectorFrom(config.camera.lookAt);
  const cameraDestinationUp = vectorFrom(config.camera.destinationUp);
  const cameraStartRotation = new THREE.Quaternion(...config.camera.startRotation);
  camera.position.copy(cameraStart);
  camera.quaternion.copy(cameraStartRotation);
  camera.up.copy(cameraDestinationUp);
  camera.position.copy(cameraDestination);
  camera.lookAt(boardTarget);
  const cameraDestinationRotation = camera.quaternion.clone();
  camera.position.copy(cameraStart);
  camera.quaternion.copy(cameraStartRotation);

  const width = Math.max(1, host.clientWidth);
  const height = Math.max(1, host.clientHeight);
  const webglRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  webglRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  webglRenderer.setSize(width, height);
  webglRenderer.outputColorSpace = THREE.SRGBColorSpace;
  webglRenderer.shadowMap.enabled = true;
  webglRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
  webglRenderer.shadowMap.autoUpdate = false;
  webglRenderer.shadowMap.needsUpdate = true;
  webglRenderer.domElement.className = "scene-canvas";
  webglRenderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(webglRenderer.domElement);

  const cssRenderer = new CSS3DRenderer();
  cssRenderer.setSize(width, height);
  cssRenderer.domElement.className = "scene-css-layer";
  host.appendChild(cssRenderer.domElement);

  const dieOverlayRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  dieOverlayRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  dieOverlayRenderer.setClearColor(0x000000, 0);
  dieOverlayRenderer.outputColorSpace = THREE.SRGBColorSpace;
  dieOverlayRenderer.setSize(width, height);
  dieOverlayRenderer.domElement.className = "die-overlay-canvas";
  document.body.appendChild(dieOverlayRenderer.domElement);
  const dieOverlayCamera = new THREE.OrthographicCamera(
    -width / 2,
    width / 2,
    height / 2,
    -height / 2,
    0.1,
    100
  );
  dieOverlayCamera.position.z = 20;
  dieOverlayCamera.lookAt(0, 0, 0);

  const boardUI = document.createElement("div");
  boardUI.className = "tabletop-ui";
  boardUI.append(match);
  const boardObject = new CSS3DObject(boardUI);
  boardObject.position.copy(vectorFrom(config.board.center));
  const basis = new THREE.Matrix4().makeBasis(
    vectorFrom(config.board.axes[0]),
    vectorFrom(config.board.axes[1]),
    vectorFrom(config.board.axes[2])
  );
  boardObject.quaternion.setFromRotationMatrix(basis);
  scene.add(boardObject);

  const normal = vectorFrom(config.board.axes[2]);
  const boardUIOffset = cameraDestinationUp.clone().multiplyScalar(1.0);
  const boardDimensions = new THREE.Vector2(config.board.width, config.board.height);
  const resizeBoard = () => {
    const elementWidth = boardUI.offsetWidth;
    const elementHeight = boardUI.offsetHeight;
    if (!elementWidth || !elementHeight) {
      return;
    }
    const scale = Math.min(
      boardDimensions.x * 0.9 / elementWidth,
      boardDimensions.y * 0.9 / elementHeight
    );
    boardObject.scale.setScalar(scale);
    boardObject.position.copy(vectorFrom(config.board.center))
      .addScaledVector(normal, 0.012)
      .add(boardUIOffset);
    boardObject.quaternion.setFromRotationMatrix(basis);
    boardObject.updateMatrixWorld(true);
  };
  boardUI.style.width = "1100px";
  const resizeObserver = new ResizeObserver(resizeBoard);
  resizeObserver.observe(boardUI);
  resizeObserver.observe(match);

  const composer = new EffectComposer(webglRenderer);
  composer.setPixelRatio(webglRenderer.getPixelRatio());
  composer.setSize(width, height);
  composer.addPass(new RenderPass(scene, camera));
  const normalRenderTarget = new THREE.WebGLRenderTarget(
    Math.floor(width * webglRenderer.getPixelRatio()),
    Math.floor(height * webglRenderer.getPixelRatio())
  );
  normalRenderTarget.texture.minFilter = THREE.NearestFilter;
  normalRenderTarget.texture.magFilter = THREE.NearestFilter;
  normalRenderTarget.texture.generateMipmaps = false;
  normalRenderTarget.depthTexture = new THREE.DepthTexture(
    normalRenderTarget.width,
    normalRenderTarget.height,
    THREE.UnsignedIntType
  );
  normalRenderTarget.depthTexture.format = THREE.DepthFormat;
  normalRenderTarget.depthTexture.minFilter = THREE.NearestFilter;
  normalRenderTarget.depthTexture.magFilter = THREE.NearestFilter;
  const normalMaterial = new THREE.MeshNormalMaterial();
  const edgeDetectPass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      tNormal: { value: null },
      tDepth: { value: null },
      resolution: {
        value: new THREE.Vector2(normalRenderTarget.width, normalRenderTarget.height)
      },
      normalThreshold: { value: 0.22 },
      depthThreshold: { value: 0.0005 },
      edgeColor: { value: new THREE.Color("#080808") }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform sampler2D tNormal;
      uniform sampler2D tDepth;
      uniform vec2 resolution;
      uniform float normalThreshold;
      uniform float depthThreshold;
      uniform vec3 edgeColor;
      varying vec2 vUv;
      void main() {
        vec4 sceneColor = texture2D(tDiffuse, vUv);
        float centerDepth = texture2D(tDepth, vUv).x;
        vec3 centerNormal = texture2D(tNormal, vUv).xyz * 2.0 - 1.0;
        float depthDelta = 0.0;
        float normalDelta = 0.0;

        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            if (x == 0 && y == 0) {
              continue;
            }
            vec2 offset = vec2(float(x), float(y)) / resolution;
            float sampleDepth = texture2D(tDepth, vUv + offset).x;
            vec3 sampleNormal = texture2D(tNormal, vUv + offset).xyz * 2.0 - 1.0;
            depthDelta = max(depthDelta, abs(centerDepth - sampleDepth));
            normalDelta = max(normalDelta, length(centerNormal - sampleNormal));
          }
        }

        float depthEdge = smoothstep(depthThreshold, depthThreshold * 3.0, depthDelta);
        float normalEdge = smoothstep(normalThreshold, normalThreshold * 2.0, normalDelta);
        float edge = max(depthEdge, normalEdge);
        gl_FragColor = vec4(mix(sceneColor.rgb, edgeColor, edge), sceneColor.a);
      }
    `
  });
  edgeDetectPass.material.uniforms.tNormal.value = normalRenderTarget.texture;
  edgeDetectPass.material.uniforms.tDepth.value = normalRenderTarget.depthTexture;
  composer.addPass(edgeDetectPass);
  const pixelationPass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      resolution: { value: new THREE.Vector2(width, height) },
      pixelSize: { value: 2 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 resolution;
      uniform float pixelSize;
      varying vec2 vUv;
      void main() {
        vec2 grid = max(resolution / pixelSize, vec2(1.0));
        vec2 sampleUv = (floor(vUv * grid) + 0.5) / grid;
        gl_FragColor = texture2D(tDiffuse, sampleUv);
      }
    `
  });
  composer.addPass(pixelationPass);
  const fxaaPass = new ShaderPass(FXAAShader);
  composer.addPass(fxaaPass);
  composer.addPass(new OutputPass());

  const updateDieOverlay = () => {
    const bounds = rollButton.getBoundingClientRect();
    const visible = !match.hidden && bounds.width > 0 && bounds.height > 0;
    dieOverlayRenderer.domElement.style.display = visible ? "block" : "none";
    if (!visible) {
      return;
    }

    const dieScale = Math.min(bounds.width, bounds.height) * 1.55 / dieModelSize;
    dieModel.scale.setScalar(dieScale);
    dieModel.position.set(
      bounds.left + bounds.width / 2 - window.innerWidth / 2,
      window.innerHeight / 2 - bounds.top - bounds.height / 2,
      0
    );
    dieOverlayRenderer.render(dieOverlayScene, dieOverlayCamera);
  };

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let entered = false;
  let transitionStart = 0;
  let transitionActive = false;
  const resize = () => {
    const viewportWidth = Math.max(1, window.innerWidth);
    const viewportHeight = Math.max(1, window.innerHeight);
    camera.aspect = viewportWidth / viewportHeight;
    camera.updateProjectionMatrix();
    webglRenderer.setSize(viewportWidth, viewportHeight);
    composer.setSize(viewportWidth, viewportHeight);
    const renderWidth = viewportWidth * webglRenderer.getPixelRatio();
    const renderHeight = viewportHeight * webglRenderer.getPixelRatio();
    normalRenderTarget.setSize(renderWidth, renderHeight);
    edgeDetectPass.material.uniforms.resolution.value.set(renderWidth, renderHeight);
    pixelationPass.material.uniforms.resolution.value.set(renderWidth, renderHeight);
    fxaaPass.material.uniforms.resolution.value.set(1 / renderWidth, 1 / renderHeight);
    cssRenderer.setSize(viewportWidth, viewportHeight);
    dieOverlayRenderer.setSize(viewportWidth, viewportHeight);
    dieOverlayCamera.left = -viewportWidth / 2;
    dieOverlayCamera.right = viewportWidth / 2;
    dieOverlayCamera.top = viewportHeight / 2;
    dieOverlayCamera.bottom = -viewportHeight / 2;
    dieOverlayCamera.updateProjectionMatrix();
    resizeBoard();
    updateDieOverlay();
  };
  let pointerInteraction = null;
  const interactiveSelector = "button, input, select, textarea, a[href], .card-slot, .player-area, #active-player-info, #opponent-info";
  const findVisibleTarget = (event, selector) => {
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    const directTarget = hit ? hit.closest(selector) : null;
    if (directTarget) {
      return directTarget;
    }
    const candidates = [...document.querySelectorAll(selector)].filter((element) => {
      const bounds = element.getBoundingClientRect();
      return bounds.width > 0 && bounds.height > 0 &&
        event.clientX >= bounds.left && event.clientX <= bounds.right &&
        event.clientY >= bounds.top && event.clientY <= bounds.bottom;
    });
    return candidates[candidates.length - 1] || null;
  };
  const findInteractiveTarget = (event) => {
    return findVisibleTarget(event, interactiveSelector);
  };
  const findDropTarget = (event) => {
    return findVisibleTarget(event, ".card-slot, .player-area, #active-player-info, #opponent-info");
  };
  const dispatchDragEvent = (type, target, event, dataTransfer, relatedTarget) => {
    target.dispatchEvent(new DragEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: event.clientX,
      clientY: event.clientY,
      dataTransfer,
      relatedTarget
    }));
  };
  // CSS3D pointer events can land on the board container instead of its visible controls.
  const handleScenePointerDown = (event) => {
    if (event.button !== 0) {
      return;
    }
    const target = findInteractiveTarget(event);
    if (!target || target.contains(event.target)) {
      return;
    }
    const source = target.closest(".hand-card[data-hand-index]");
    pointerInteraction = {
      target,
      source: source?.draggable ? source : null,
      dataTransfer: source?.draggable ? new DataTransfer() : null,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      started: false,
      dropTarget: null
    };
  };
  const handleScenePointerMove = (event) => {
    const interaction = pointerInteraction;
    if (!interaction) {
      return;
    }
    if (!interaction.started &&
        Math.hypot(event.clientX - interaction.startX, event.clientY - interaction.startY) > 8) {
      interaction.moved = true;
      if (!interaction.source) {
        return;
      }
      interaction.started = true;
      dispatchDragEvent("dragstart", interaction.source, event, interaction.dataTransfer, null);
    }
    if (!interaction.started) {
      return;
    }
    const nextTarget = findDropTarget(event);
    if (nextTarget !== interaction.dropTarget) {
      if (interaction.dropTarget) {
        dispatchDragEvent(
          "dragleave",
          interaction.dropTarget,
          event,
          interaction.dataTransfer,
          nextTarget
        );
      }
      interaction.dropTarget = nextTarget;
    }
    if (interaction.dropTarget) {
      dispatchDragEvent("dragover", interaction.dropTarget, event, interaction.dataTransfer, null);
    }
    event.preventDefault();
  };
  const handleScenePointerUp = (event) => {
    const interaction = pointerInteraction;
    pointerInteraction = null;
    if (!interaction) {
      return;
    }
    if (interaction.started) {
      const dropTarget = findDropTarget(event);
      if (dropTarget) {
        dispatchDragEvent("dragover", dropTarget, event, interaction.dataTransfer, null);
        dispatchDragEvent("drop", dropTarget, event, interaction.dataTransfer, null);
      }
      dispatchDragEvent("dragend", interaction.source, event, interaction.dataTransfer, null);
      event.preventDefault();
      return;
    }
    const target = findInteractiveTarget(event);
    if (!interaction.moved && target === interaction.target && !target.disabled) {
      target.focus();
      if (target instanceof HTMLSelectElement) {
        if (typeof target.showPicker === "function") {
          target.showPicker();
        } else {
          target.click();
        }
      } else {
        target.dispatchEvent(new MouseEvent("click", {
          bubbles: true,
          cancelable: true,
          clientX: event.clientX,
          clientY: event.clientY,
          detail: 1,
          view: window
        }));
      }
    }
  };
  window.addEventListener("pointerdown", handleScenePointerDown, true);
  window.addEventListener("pointermove", handleScenePointerMove, true);
  window.addEventListener("pointerup", handleScenePointerUp, true);
  window.addEventListener("resize", resize);
  resize();

  const tableIntersections = (event) => {
    const bounds = webglRenderer.domElement.getBoundingClientRect();
    pointer.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1
    );
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObject(gltf.scene, true)
      .some((hit) => findAncestor(hit.object, TABLE_OBJECT_NAME));
  };

  const handlePointerUp = (event) => {
    if (entered || transitionActive || event.button !== 0 || entryCard.contains(event.target)) {
      return;
    }
    if (!tableIntersections(event)) {
      return;
    }
    entered = true;
    transitionActive = true;
    transitionStart = performance.now();
  };
  window.addEventListener("pointerup", handlePointerUp);

  const handlePointerMove = (event) => {
    if (entered || entryCard.contains(event.target)) {
      return;
    }
    host.style.cursor = tableIntersections(event) ? "pointer" : "default";
  };
  window.addEventListener("pointermove", handlePointerMove);

  const animate = (time) => {
    if (transitionActive) {
      const progress = Math.min((time - transitionStart) / TRANSITION_DURATION, 1);
      const eased = 0.5 - Math.cos(progress * Math.PI) * 0.5;
      camera.fov = cameraStartFov + (MATCH_CAMERA_FOV - cameraStartFov) * eased;
      camera.updateProjectionMatrix();
      camera.position.lerpVectors(cameraStart, cameraDestination, eased);
      camera.quaternion.slerpQuaternions(
        cameraStartRotation,
        cameraDestinationRotation,
        eased
      );
      if (progress === 1) {
        transitionActive = false;
        resizeBoard();
        onEnter();
      }
    } else if (entered) {
      camera.fov = MATCH_CAMERA_FOV;
      camera.position.copy(cameraDestination);
      camera.quaternion.copy(cameraDestinationRotation);
    }

    const previousRenderTarget = webglRenderer.getRenderTarget();
    const previousOverrideMaterial = scene.overrideMaterial;
    try {
      scene.overrideMaterial = normalMaterial;
      webglRenderer.setRenderTarget(normalRenderTarget);
      webglRenderer.clear();
      webglRenderer.render(scene, camera);
    } finally {
      scene.overrideMaterial = previousOverrideMaterial;
      webglRenderer.setRenderTarget(previousRenderTarget);
    }

    composer.render();
    cssRenderer.render(scene, camera);
    updateDieOverlay();
    requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);

  return {
    dispose() {
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handleScenePointerDown, true);
      window.removeEventListener("pointermove", handleScenePointerMove, true);
      window.removeEventListener("pointerup", handleScenePointerUp, true);
      resizeObserver.disconnect();
      composer.dispose();
      normalRenderTarget.dispose();
      normalMaterial.dispose();
      toonGradientMap.dispose();
      for (const material of toonMaterials) {
        material.dispose();
      }
      webglRenderer.dispose();
      dieOverlayRenderer.dispose();
      dieOverlayRenderer.domElement.remove();
    }
  };
}
