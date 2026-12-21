import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Entity } from './EngineCore';
import type { EngineSettings } from './EngineSettings';

interface RigEntry {
  root: THREE.Object3D;
  kind: Entity['kind'];
  modelUrl?: string;
  mixer?: THREE.AnimationMixer;
  limbs?: {
    leftArm: THREE.Object3D;
    rightArm: THREE.Object3D;
    leftLeg: THREE.Object3D;
    rightLeg: THREE.Object3D;
    torso: THREE.Object3D;
  };
}

export class Renderer3D {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private hemiLight: THREE.HemisphereLight;
  private dirLight: THREE.DirectionalLight;
  private gridHelper: THREE.GridHelper;
  private floorMesh: THREE.Mesh;
  private floorTexture: THREE.Texture | null = null;
  private floorTextureUrl?: string;

  private rigs = new Map<string, RigEntry>();
  private loadingUrls = new Set<string>();
  private gltfLoader = new GLTFLoader();
  private textureLoader = new THREE.TextureLoader();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#f8fafc');
    this.scene.fog = new THREE.FogExp2('#eef2f6', 0.018);

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;

    this.camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 240);
    this.camera.position.set(0, 7, 12);
    this.camera.lookAt(0, 1, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.hemiLight = new THREE.HemisphereLight('#ffffff', '#94a3b8', 1.15);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight('#ffffff', 1.5);
    this.dirLight.position.set(10, 18, 12);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 1;
    this.dirLight.shadow.camera.far = 60;
    const d = 18;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.scene.add(this.dirLight);

    this.gridHelper = new THREE.GridHelper(28, 28, '#2563eb', '#cbd5e1');
    this.gridHelper.position.y = 0.01;
    this.scene.add(this.gridHelper);

    const floorGeo = new THREE.PlaneGeometry(32, 32);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.85,
      metalness: 0.05,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.receiveShadow = true;
    this.floorMesh.userData.entityId = 'ground-1';
    this.scene.add(this.floorMesh);
  }

  resize(): void {
    const width = this.container.clientWidth || 800;
    const height = this.container.clientHeight || 520;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  resetCamera(): void {
    this.camera.position.set(0, 7, 12);
    this.camera.lookAt(0, 1, 0);
  }

  dispose(): void {
    this.rigs.forEach((rig) => this.disposeRig(rig));
    this.rigs.clear();

    this.floorTexture?.dispose();
    this.floorTexture = null;

    this.floorMesh.geometry.dispose();
    (this.floorMesh.material as THREE.Material).dispose();

    this.scene.remove(this.floorMesh);
    this.scene.remove(this.gridHelper);
    this.gridHelper.geometry.dispose();
    (this.gridHelper.material as THREE.Material).dispose();

    this.scene.remove(this.dirLight);
    this.dirLight.castShadow = false;

    this.scene.remove(this.hemiLight);

    while (this.scene.children.length > 0) {
      const child = this.scene.children[0];
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
      this.scene.remove(child);
    }

    this.container.removeChild(this.renderer.domElement);
    this.renderer.dispose();
  }

  private disposeRig(rig: RigEntry): void {
    this.scene.remove(rig.root);
    rig.mixer?.stopAllAction();
    rig.root.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry?.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material?.dispose();
        }
      }
    });
  }

  applySettings(settings: EngineSettings): void {
    const env = settings.environment;

    if (this.camera.fov !== settings.cameraFov) {
      this.camera.fov = settings.cameraFov;
      this.camera.updateProjectionMatrix();
    }

    this.renderer.shadowMap.enabled = settings.shadowsEnabled;
    this.dirLight.castShadow = settings.shadowsEnabled;
    this.dirLight.intensity = env.lightIntensity;
    this.hemiLight.intensity = env.lightIntensity * 0.7;

    this.scene.background = new THREE.Color(env.skyTop);
    this.scene.fog = new THREE.FogExp2(env.fogColor, env.fogDensity);

    this.gridHelper.visible = settings.showGrid;
    const gridMats = Array.isArray(this.gridHelper.material)
      ? this.gridHelper.material
      : [this.gridHelper.material];
    for (const mat of gridMats) {
      if (mat instanceof THREE.LineBasicMaterial) {
        mat.color.set(env.gridColor);
      }
    }

    const floorMat = this.floorMesh.material as THREE.MeshStandardMaterial;
    floorMat.color.set(env.floorColor);

    if (env.customFloorUrl && env.customFloorUrl !== this.floorTextureUrl) {
      this.floorTextureUrl = env.customFloorUrl;
      this.textureLoader.load(env.customFloorUrl, (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(6, 6);
        tex.colorSpace = THREE.SRGBColorSpace;
        this.floorTexture?.dispose();
        this.floorTexture = tex;
        floorMat.map = tex;
        floorMat.needsUpdate = true;
      });
    } else if (!env.customFloorUrl && this.floorTextureUrl) {
      this.floorTextureUrl = undefined;
      this.floorTexture?.dispose();
      this.floorTexture = null;
      floorMat.map = null;
      floorMat.needsUpdate = true;
    }
  }

  private tagHierarchy(obj: THREE.Object3D, entityId: string, castShadow: boolean): void {
    obj.traverse((child) => {
      child.userData.entityId = entityId;
      if (child instanceof THREE.Mesh) {
        child.castShadow = castShadow;
        child.receiveShadow = true;
      }
    });
  }

  private buildCharacterRig(entity: Entity): RigEntry {
    const primaryMat = new THREE.MeshStandardMaterial({
      color: entity.color,
      roughness: 0.35,
      metalness: 0.15,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.5,
      metalness: 0.25,
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.9, 0.4), primaryMat);
    torso.position.y = 1.0;

    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, 0.4), accentMat);
    hips.position.y = 0.45;

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.52, 0.5), accentMat);
    head.position.y = 1.68;

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.12), visorMat);
    visor.position.set(0, 1.68, 0.23);
    visor.name = 'visor';

    const makeLimb = (x: number, y: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.5, 4, 8), accentMat);
      mesh.position.y = -0.3;
      pivot.add(mesh);
      return pivot;
    };

    const leftArm = makeLimb(-0.5, 1.25);
    const rightArm = makeLimb(0.5, 1.25);
    const leftLeg = makeLimb(-0.22, 0.55);
    const rightLeg = makeLimb(0.22, 0.55);

    const group = new THREE.Group();
    group.add(torso, hips, head, visor, leftArm, rightArm, leftLeg, rightLeg);
    this.tagHierarchy(group, entity.id, true);

    return {
      root: group,
      kind: entity.kind,
      limbs: { leftArm, rightArm, leftLeg, rightLeg, torso },
    };
  }

  private buildPrimitive(entity: Entity): RigEntry {
    let geometry: THREE.BufferGeometry;
    if (entity.kind === 'coin') {
      geometry = new THREE.CylinderGeometry(0.45, 0.45, 0.14, 24);
      geometry.rotateZ(Math.PI / 2);
    } else if (entity.kind === 'food' || entity.kind === 'sphere') {
      geometry = new THREE.SphereGeometry(0.54, 24, 24);
    } else {
      geometry = new THREE.BoxGeometry(1, 1, 1);
    }

    const material = new THREE.MeshStandardMaterial({
      color: entity.color,
      roughness: entity.kind === 'coin' ? 0.2 : 0.45,
      metalness: entity.kind === 'coin' ? 0.75 : 0.1,
      emissive: entity.kind === 'coin' ? '#854d0e' : '#000000',
      emissiveIntensity: entity.kind === 'coin' ? 0.2 : 0,
    });

    const mesh = new THREE.Mesh(geometry, material);
    this.tagHierarchy(mesh, entity.id, true);
    return { root: mesh, kind: entity.kind };
  }

  private attachGlbModel(entityId: string, modelUrl: string): void {
    const key = `${entityId}:${modelUrl}`;
    if (this.loadingUrls.has(key)) return;
    this.loadingUrls.add(key);

    this.gltfLoader.load(
      modelUrl,
      (gltf) => {
        this.loadingUrls.delete(key);
        const existing = this.rigs.get(entityId);
        if (!existing || existing.modelUrl !== modelUrl) return;

        const box = new THREE.Box3().setFromObject(gltf.scene);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.y, size.x, size.z, 0.001);
        const normScale = 1.6 / maxDim;
        gltf.scene.scale.setScalar(normScale);

        const center = new THREE.Vector3();
        box.getCenter(center);
        gltf.scene.position.sub(center.multiplyScalar(normScale));
        gltf.scene.position.y += 0.8;

        this.tagHierarchy(gltf.scene, entityId, true);

        const holder = new THREE.Group();
        holder.add(gltf.scene);

        let mixer: THREE.AnimationMixer | undefined;
        if (gltf.animations.length > 0) {
          mixer = new THREE.AnimationMixer(gltf.scene);
          mixer.clipAction(gltf.animations[0]).play();
        }

        this.disposeRig(existing);
        this.scene.add(holder);
        this.rigs.set(entityId, {
          root: holder,
          kind: existing.kind,
          modelUrl,
          mixer,
        });
      },
      undefined,
      (err) => {
        this.loadingUrls.delete(key);
        console.warn('GLB load failed, keeping rig fallback:', err);
      }
    );
  }

  sync(
    entities: Entity[],
    selectedId: string | null,
    elapsed: number,
    dt: number,
    followPlayer: boolean,
    settings: EngineSettings
  ): void {
    this.applySettings(settings);

    const activeIds = new Set(entities.filter((e) => e.kind !== 'plane').map((e) => e.id));

    for (const [id, rig] of this.rigs.entries()) {
      if (!activeIds.has(id)) {
        this.disposeRig(rig);
        this.rigs.delete(id);
      }
    }

    let playerPos: THREE.Vector3 | null = null;

    for (const entity of entities) {
      if (entity.kind === 'plane') continue;

      const modelUrl = typeof entity.meta?.modelUrl === 'string' ? entity.meta.modelUrl : undefined;
      const existingRig = this.rigs.get(entity.id);
      const isLoadingGlb = Boolean(modelUrl && this.loadingUrls.has(`${entity.id}:${modelUrl}`));

      const needsRebuild =
        !existingRig ||
        existingRig.kind !== entity.kind ||
        (Boolean(modelUrl) && existingRig.modelUrl !== modelUrl && !isLoadingGlb);

      let activeRig: RigEntry;

      if (needsRebuild) {
        if (existingRig) {
          this.disposeRig(existingRig);
        }
        activeRig =
          entity.kind === 'player'
            ? this.buildCharacterRig(entity)
            : this.buildPrimitive(entity);
        activeRig.modelUrl = modelUrl;
        this.rigs.set(entity.id, activeRig);
        this.scene.add(activeRig.root);

        if (modelUrl && entity.kind === 'player') {
          this.attachGlbModel(entity.id, modelUrl);
        }
      } else if (existingRig) {
        activeRig = existingRig;
      } else {
        continue;
      }

      activeRig.mixer?.update(dt);

      activeRig.root.position.set(entity.position.x, entity.position.y, entity.position.z);
      activeRig.root.rotation.set(entity.rotation.x, entity.rotation.y, entity.rotation.z);
      activeRig.root.scale.set(entity.scale.x, entity.scale.y, entity.scale.z);

      if (entity.kind === 'player') {
        playerPos = activeRig.root.position.clone();
        const speed = Number(entity.meta?.speed ?? 0);
        if (activeRig.limbs) {
          const swing = speed > 0.2 ? Math.sin(elapsed * 14) * 0.65 : 0;
          activeRig.limbs.leftLeg.rotation.x = swing;
          activeRig.limbs.rightLeg.rotation.x = -swing;
          activeRig.limbs.rightArm.rotation.x = swing * 0.8;
          activeRig.limbs.leftArm.rotation.x = -swing * 0.8;
          activeRig.limbs.torso.rotation.x = speed > 0.2 ? 0.12 : 0;

          // Banking / tilt when strafing sideways.
          const moveX = Number(entity.meta?.moveX ?? 0);
          const bank = Math.max(-1, Math.min(1, moveX)) * 0.3;
          activeRig.root.rotation.z = bank;

          // Landing squash-and-stretch.
          const vy = Number(entity.meta?.vy ?? 0);
          const grounded = entity.position.y <= 0.02;
          const squash = grounded && Math.abs(vy) > 1.5 ? 0.5 : 0;
          activeRig.root.scale.y = 1 - squash * 0.15;
          activeRig.root.scale.x = 1 + squash * 0.05;
          activeRig.root.scale.z = 1 + squash * 0.05;
        }
      }

      const isSelected = entity.id === selectedId;
      const hasCustomGlb = Boolean(activeRig.modelUrl);

      activeRig.root.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
          if (!hasCustomGlb && child.name !== 'visor') {
            if (entity.kind === 'player' && child.geometry instanceof THREE.BoxGeometry) {
              child.material.color.set(entity.color);
            } else if (entity.kind !== 'player') {
              child.material.color.set(entity.color);
            }
          }
          child.material.emissive.set(
            isSelected ? '#2563eb' : entity.kind === 'coin' ? '#854d0e' : '#000000'
          );
          child.material.emissiveIntensity = isSelected ? 0.35 : entity.kind === 'coin' ? 0.2 : 0;
        }
      });
    }

    if (followPlayer && playerPos) {
      const targetPos = new THREE.Vector3(playerPos.x * 0.65, playerPos.y + 6.8, playerPos.z + 11.2);
      this.camera.position.lerp(targetPos, 0.08);
      this.camera.lookAt(playerPos.x * 0.5, playerPos.y + 1.0, playerPos.z - 2.5);
    }
  }

  pickEntity(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const targets = Array.from(this.rigs.values()).map((r) => r.root);
    const hits = this.raycaster.intersectObjects(targets, true);

    for (const hit of hits) {
      const id = hit.object.userData.entityId as string | undefined;
      if (id && id !== 'ground-1') return id;
    }
    return null;
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }
}
