
import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { PLACEHOLDER_IMAGE } from "../config/store";
import { MeshoptDecoder } from "meshoptimizer";

// Convert the original texture to grayscale,
// then apply the selected fabric color while preserving texture details.
function createTintedTexture(originalTexture, colorHex) {
  if (!originalTexture?.image) return null;

  const image = originalTexture.image;
  const canvas = document.createElement("canvas");

  canvas.width = image.width || image.videoWidth;
  canvas.height = image.height || image.videoHeight;

  if (!canvas.width || !canvas.height) return null;

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  try {
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

    const imageData = ctx.getImageData(
      0,
      0,
      canvas.width,
      canvas.height
    );

    const pixels = imageData.data;
    const hex = colorHex.replace("#", "");

    const targetR = parseInt(hex.substring(0, 2), 16);
    const targetG = parseInt(hex.substring(2, 4), 16);
    const targetB = parseInt(hex.substring(4, 6), 16);

    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];

      const luminance =
        (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      const brightness = 0.65 + luminance * 0.35;

      pixels[i] = targetR * brightness;
      pixels[i + 1] = targetG * brightness;
      pixels[i + 2] = targetB * brightness;
    }

    ctx.putImageData(imageData, 0, 0);

    // Do NOT clone the original texture: Texture.clone() shares the
    // same Source, so assigning .image would overwrite the original's
    // pixels too — and "Original" could never restore the true colours
    // (and re-tinting would tint the already-tinted canvas). A fresh
    // CanvasTexture keeps the original texture untouched.
    const tintedTexture = new THREE.CanvasTexture(canvas);

    tintedTexture.colorSpace = THREE.SRGBColorSpace;
    tintedTexture.wrapS = originalTexture.wrapS;
    tintedTexture.wrapT = originalTexture.wrapT;
    tintedTexture.repeat.copy(originalTexture.repeat);
    tintedTexture.offset.copy(originalTexture.offset);
    tintedTexture.anisotropy = originalTexture.anisotropy;

    return tintedTexture;
  } catch (error) {
    console.error("Failed to tint furniture texture:", error);
    return null;
  }
}

const FABRIC_COLORS = [
  { name: "Sand", hex: "#c9b79c" },
  { name: "Ivory", hex: "#e7dfd1" },
  { name: "Olive", hex: "#68745a" },
  { name: "Terracotta", hex: "#a65f48" },
  { name: "Charcoal", hex: "#454545" },
];

// Only fabric / soft-furnishing materials are recolored. The GLB material
// names say so explicitly (Fabric_*, Linen_*, Knit_Throw, Shade_*, Duvet /
// Pillowcases / Sheet / Mattress cover, ...). Wood, metal, brass, books,
// ceramic and bulbs keep their true colours. Two models whose material
// names carry no such signal stay NOT recolored: the nightstand is all
// oak (one textured material, drawer + body) and the table lamp's linen
// shade shares one material/mesh with its wooden base, so tinting it
// would tint the wood too — see COLOR_MATERIALS.md for the
// per-product table and the evidence. The pendant is the exception:
// 'cream' is its matte-glass shade (see below).
const RECOLORABLE_MATERIAL_NAME =
  /fabric|linen|knit|shade|duvet|pillow|sheet|mattress|ticking|cotton|wool|velvet|upholster/i;

function isRecolorableMaterial(material, modelUrl) {
  if (!material) return false;

  // nord-sofa has a single textured fabric material ('furniture_texture').
  if (modelUrl?.includes("nord-sofa")) return true;

  // pendant-light: 'cream' is the shade — the big dome mesh (0.58 m wide,
  // roughness 0.9, matte glass per the product description). 'light' is
  // the bulb sphere and 'dark' the cap + cord, so they stay untouched.
  // Do NOT add 'cream' to the global pattern: the word is too vague.
  if (modelUrl?.includes("pendant-light") && material.name === "cream")
    return true;

  return RECOLORABLE_MATERIAL_NAME.test(material.name || "");
}

// Apply a fabric colour to every recolorable material in the model.
// Called in the loader callback (before the model is shown) and again
// whenever the user picks a different swatch.
function applyFabricColor(root, colorHex, modelUrl) {
  if (!root || !colorHex) return;

  root.traverse((node) => {
    if (!node.isMesh) return;

    const materials = Array.isArray(node.material)
      ? node.material
      : [node.material];

    materials.forEach((material) => {
      if (!material?.color) return;
      if (!isRecolorableMaterial(material, modelUrl)) return;

      if (material.userData.tintedMap) {
        material.userData.tintedMap.dispose();
        material.userData.tintedMap = null;
      }

      if (material.userData.originalMap) {
        material.map = material.userData.originalMap;

        const tintedMap = createTintedTexture(
          material.userData.originalMap,
          colorHex
        );

        if (tintedMap) {
          material.map = tintedMap;
          material.userData.tintedMap = tintedMap;
          material.color.set("#ffffff");
        } else {
          // Texture could not be redrawn yet: multiply the colour
          // so the model still opens in the chosen colour.
          material.color.set(colorHex);
        }
      } else {
        material.color.set(colorHex);
      }

      material.needsUpdate = true;
    });
  });
}

function disposeObject(root) {
  if (!root) return;

  const texturesToDispose = new Set();

  root.traverse((node) => {
    if (!node.isMesh) return;

    node.geometry?.dispose();

    const materials = Array.isArray(node.material)
      ? node.material
      : [node.material];

    materials.forEach((material) => {
      if (!material) return;

      Object.values(material).forEach((value) => {
        if (value?.isTexture) {
          texturesToDispose.add(value);
        }
      });

      if (material.userData?.originalMap) {
        texturesToDispose.add(material.userData.originalMap);
      }

      if (material.userData?.tintedMap) {
        texturesToDispose.add(material.userData.tintedMap);
      }

      material.dispose();
    });
  });

  texturesToDispose.forEach((texture) => {
    texture.dispose();
  });
}

export default function Product3DViewport({
  modelUrl,
  posterImage,
  productName,
}) {
  const hostRef = useRef(null);
  const modelRef = useRef(null);

  const [status, setStatus] = useState(
    modelUrl ? "loading" : "missing"
  );

  // Every product opens with the first fabric colour (Sand)
  // already selected and applied. Products with no fabric keep
  // their true colours, because the tint only touches fabric.
  const defaultColorForModel = () => FABRIC_COLORS[0].hex;
  const [selectedColor, setSelectedColor] = useState(() =>
    defaultColorForModel(modelUrl)
  );

  const [hasRecolorableColor, setHasRecolorableColor] =
    useState(false);

  useEffect(() => {
    const host = hostRef.current;

    if (!host || !modelUrl) {
      setStatus("missing");
      return undefined;
    }

    let disposed = false;
    let frameId = 0;
    let loadedRoot = null;

    setStatus("loading");
    setSelectedColor(defaultColorForModel(modelUrl));
    setHasRecolorableColor(false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#e9e5de");

    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 1000);
    camera.position.set(3, 2.1, 4);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
    });

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, 2)
    );

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    renderer.setSize(host.clientWidth, host.clientHeight);

    renderer.domElement.className = "product-3d-canvas";

    host.appendChild(renderer.domElement);

    // KTX2 Loader
    const ktx2Loader = new KTX2Loader();

    ktx2Loader.setTranscoderPath("/basis/");
    ktx2Loader.detectSupport(renderer);

    // Lighting
    scene.add(
      new THREE.HemisphereLight(
        0xffffff,
        0xb5a994,
        2.2
      )
    );

    const keyLight = new THREE.DirectionalLight(
      0xffffff,
      3.0
    );

    keyLight.position.set(4, 6, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 25;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(
      0xffffff,
      1.3
    );

    fillLight.position.set(-4, 3, -3);
    scene.add(fillLight);

    // Ground shadow
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.ShadowMaterial({
        opacity: 0.13,
      })
    );

    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.receiveShadow = true;

    scene.add(ground);

    // Orbit Controls
    const controls = new OrbitControls(
      camera,
      renderer.domElement
    );

    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = false;

    // Full 360-degree horizontal rotation
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;

    // Allow viewing the model from top to bottom
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = Math.PI;

    controls.minDistance = 1.2;
    controls.maxDistance = 12;

    // GLTF Loader
    const loader = new GLTFLoader();

    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.setKTX2Loader(ktx2Loader);

    loader.load(
      modelUrl,

      (gltf) => {
        if (disposed) {
          disposeObject(gltf.scene);
          return;
        }

        loadedRoot = gltf.scene;
        modelRef.current = loadedRoot;

        let hasRecolorable = false;

        loadedRoot.traverse((node) => {
          if (!node.isMesh) return;

          node.castShadow = true;
          node.receiveShadow = true;

          const materials = Array.isArray(node.material)
            ? node.material
            : [node.material];

          materials.forEach((material) => {
            if (!material) return;

            if (material.map) {
              material.userData.originalMap = material.map;
            }

            if (material.color) {
              material.userData.originalColor =
                material.color.clone();
            }

            if (isRecolorableMaterial(material, modelUrl)) {
              hasRecolorable = true;
            }
          });
        });

        setHasRecolorableColor(hasRecolorable);

        // Tint before the first frame is shown, so the model never
        // appears in its original colours waiting for a swatch click.
        applyFabricColor(
          loadedRoot,
          defaultColorForModel(modelUrl),
          modelUrl
        );

        // Center and scale model
        const bounds = new THREE.Box3().setFromObject(
          loadedRoot
        );

        const size = bounds.getSize(new THREE.Vector3());
        const center = bounds.getCenter(new THREE.Vector3());

        loadedRoot.position.sub(center);

        const maxDimension =
          Math.max(size.x, size.y, size.z) || 1;

        loadedRoot.scale.setScalar(
          2.6 / maxDimension
        );

        scene.add(loadedRoot);

        // Fix 4 — put the model's base on the ground plane (y = 0).
        // Recompute the bounds after scaling: the pre-scale centre
        // offset is not exact once the scale differs from 1, so shift
        // by the actual world-space bottom.
        const fittedBounds = new THREE.Box3().setFromObject(
          loadedRoot
        );
        loadedRoot.position.y -= fittedBounds.min.y;
        fittedBounds.translate(
          new THREE.Vector3(0, -fittedBounds.min.y, 0)
        );

        // Fix 1 — fit the camera to this model's bounding sphere,
        // keeping the current viewing direction. Tall models (chair,
        // nightstand, pendant) were cut off by the fixed camera.
        const sphere = fittedBounds.getBoundingSphere(
          new THREE.Sphere()
        );
        const viewDirection = new THREE.Vector3(
          3.1,
          1.9,
          3.7
        ).normalize();
        const hostAspect =
          host.clientWidth / host.clientHeight || 1;
        const verticalHalfFov = THREE.MathUtils.degToRad(
          camera.fov / 2
        );
        const horizontalHalfFov = Math.atan(
          Math.tan(verticalHalfFov) * hostAspect
        );
        const fitHalfFov = Math.min(
          verticalHalfFov,
          horizontalHalfFov
        );
        const distance =
          (sphere.radius / Math.sin(fitHalfFov)) * 1.15;
        camera.position.copy(sphere.center).addScaledVector(
          viewDirection,
          distance
        );
        controls.target.copy(sphere.center);
        controls.minDistance = distance * 0.4;
        controls.maxDistance = distance * 3;
        controls.update();

        // Fix 3 — size the shadow camera to this model.
        keyLight.shadow.camera.left = -(sphere.radius + 1);
        keyLight.shadow.camera.right = sphere.radius + 1;
        keyLight.shadow.camera.top = sphere.radius + 1;
        keyLight.shadow.camera.bottom = -(sphere.radius + 1);
        keyLight.shadow.camera.updateProjectionMatrix();

        setStatus("ready");
      },

      undefined,

      (error) => {
        console.error(
          "3D model failed to load:",
          modelUrl,
          error
        );

        if (!disposed) {
          setStatus("error");
        }
      }
    );

    // Resize
    const resize = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;

      if (!width || !height) return;

      camera.aspect = width / height;
      camera.updateProjectionMatrix();

      renderer.setSize(width, height);
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);

    // Animation
    const animate = () => {
      frameId = requestAnimationFrame(animate);

      controls.update();
      renderer.render(scene, camera);
    };

    animate();

    // Cleanup
    return () => {
      disposed = true;

      cancelAnimationFrame(frameId);

      resizeObserver.disconnect();

      controls.dispose();

      scene.remove(loadedRoot);

      disposeObject(loadedRoot);

      ground.geometry.dispose();
      ground.material.dispose();

      ktx2Loader.dispose();

      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();

      modelRef.current = null;
    };
  }, [modelUrl]);

  // Keep the canvas aria-label in step with the product name
  // (e.g. on a language switch) without reloading the model.
  // `status` re-applies it after a model change, which recreates
  // the canvas element.
  useEffect(() => {
    const canvas =
      hostRef.current?.querySelector(".product-3d-canvas");

    if (canvas) {
      canvas.setAttribute(
        "aria-label",
        `${productName} interactive 3D model`
      );
    }
  }, [productName, status]);

  // Furniture color customization — fabric / soft parts only.
  useEffect(() => {
    if (!modelRef.current || status !== "ready") {
      return;
    }

    if (selectedColor === null) {
      modelRef.current.traverse((node) => {
        if (!node.isMesh) return;

        const materials = Array.isArray(node.material)
          ? node.material
          : [node.material];

        materials.forEach((material) => {
          if (!material?.color) return;
          if (!isRecolorableMaterial(material, modelUrl)) return;

          if (material.userData.tintedMap) {
            material.userData.tintedMap.dispose();
            material.userData.tintedMap = null;
          }

          if (material.userData.originalMap) {
            material.map = material.userData.originalMap;
          }

          if (material.userData.originalColor) {
            material.color.copy(material.userData.originalColor);
          }

          material.needsUpdate = true;
        });
      });
      return;
    }

    applyFabricColor(modelRef.current, selectedColor, modelUrl);
  }, [selectedColor, status, modelUrl]);

  return (
    <div
      className="viewer-stage product-3d-slot product-3d-live"
      role="group"
      aria-label={productName}
    >
      {(status === "missing" || status === "error") && (
        <img
          className="slot-poster"
          src={posterImage || PLACEHOLDER_IMAGE}
          alt=""
          onError={(event) => {
            event.currentTarget.src = PLACEHOLDER_IMAGE;
          }}
        />
      )}

      <div
        className="product-3d-host"
        ref={hostRef}
      />

      {status === "loading" && (
        <div className="viewer-message">
          Loading 3D model…
        </div>
      )}

      {status === "missing" && (
        <div className="viewer-message">
          3D model is not available for this product yet.
        </div>
      )}

      {status === "error" && (
        <div className="viewer-message">
          Could not load the 3D model. Showing product image instead.
        </div>
      )}

      {status === "ready" && hasRecolorableColor && (
        <div
          className="product-3d-controls"
          aria-label="Furniture color options"
        >
          <span className="color-label">
            Color
          </span>

          {FABRIC_COLORS.map((color) => (
            <button
              key={color.hex}
              type="button"
              className={`color-swatch ${
                selectedColor === color.hex
                  ? "is-selected"
                  : ""
              }`}
              style={{
                backgroundColor: color.hex,
              }}
              title={color.name}
              aria-label={`Change ${productName} color to ${color.name}`}
              onClick={() =>
                setSelectedColor(color.hex)
              }
            />
          ))}
        </div>
      )}

      <div className="viewer-gesture-hint">
        Drag to rotate · Scroll to zoom
      </div>
    </div>
  );
}
