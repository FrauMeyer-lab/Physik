import * as THREE from 'three';
import { OrbitControls } from './three-r160/OrbitControls.js';

const mount = document.getElementById('lever3d');
if (mount) {
  try {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#14203a');
    scene.fog = new THREE.Fog('#14203a', 8, 17);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(-0.7, 2.7, 7.3);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.2, 0);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 4;
    controls.maxDistance = 9;
    controls.minPolarAngle = 0.55;
    controls.maxPolarAngle = 1.48;
    controls.minAzimuthAngle = -0.75;
    controls.maxAzimuthAngle = 0.75;

    scene.add(new THREE.HemisphereLight('#d8eaff', '#394655', 1.35));
    const key = new THREE.DirectionalLight('#fff0d9', 3.2);
    key.position.set(3.5, 6, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -5; key.shadow.camera.right = 5;
    key.shadow.camera.top = 5; key.shadow.camera.bottom = -5;
    key.shadow.normalBias = 0.025;
    scene.add(key);
    const rim = new THREE.DirectionalLight('#7fb7ff', 1.5);
    rim.position.set(-4, 3, -2);
    scene.add(rim);
    const fill = new THREE.PointLight('#ffd29a', 9, 8);
    fill.position.set(-3, 3, 3);
    scene.add(fill);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#66717e', roughness: 0.92, metalness: 0.08 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const floorGrid = new THREE.GridHelper(16, 32, '#5e7181', '#5e7181');
    floorGrid.position.y = 0.008;
    floorGrid.material.transparent = true;
    floorGrid.material.opacity = 0.2;
    scene.add(floorGrid);
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(18, 8), new THREE.MeshStandardMaterial({ color: '#1b2940', roughness: 0.95 }));
    backWall.position.set(0, 3.8, -4.5);
    backWall.receiveShadow = true;
    scene.add(backWall);
    const backBand = new THREE.Mesh(new THREE.BoxGeometry(15, 0.12, 0.05), new THREE.MeshStandardMaterial({ color: '#2b4a61', roughness: 0.7 }));
    backBand.position.set(0, 2.25, -4.42);
    scene.add(backBand);

    function woodTexture(withScale) {
      const canvas = document.createElement('canvas');
      canvas.width = 2048; canvas.height = 256;
      const ctx = canvas.getContext('2d');
      const gradient = ctx.createLinearGradient(0, 0, 0, 256);
      gradient.addColorStop(0, '#d7a06c'); gradient.addColorStop(0.55, '#c58a53'); gradient.addColorStop(1, '#a66a3e');
      ctx.fillStyle = gradient; ctx.fillRect(0, 0, 2048, 256);
      for (let i = 0; i < 80; i++) {
        const y = (i * 73) % 256;
        ctx.strokeStyle = `rgba(98,49,22,${0.035 + (i % 5) * 0.012})`;
        ctx.lineWidth = 1 + (i % 3);
        ctx.beginPath(); ctx.moveTo(0, y);
        for (let x = 0; x <= 2048; x += 64) ctx.lineTo(x, y + Math.sin(x / 160 + i) * 3);
        ctx.stroke();
      }
      if (withScale) {
        ctx.fillStyle = '#28180b'; ctx.textAlign = 'center'; ctx.font = 'bold 43px system-ui';
        for (let cm = 0; cm <= 100; cm += 5) {
          const x = 50 + cm / 100 * 1948;
          ctx.fillRect(x - 2, 10, 4, cm % 10 === 0 ? 56 : 33);
          if (cm % 10 === 0) ctx.fillText(String(cm), x, 122);
        }
      }
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      return texture;
    }
    const wood = woodTexture(false), scaleWood = woodTexture(true);
    const matWood = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.67 });
    const matScale = new THREE.MeshStandardMaterial({ map: scaleWood, roughness: 0.65 });
    const matMetal = new THREE.MeshStandardMaterial({ color: '#b8c2ca', metalness: 0.82, roughness: 0.25 });
    const matDark = new THREE.MeshStandardMaterial({ color: '#4b5964', metalness: 0.65, roughness: 0.3 });
    const matRed = new THREE.MeshStandardMaterial({ color: '#df553a', metalness: 0.1, roughness: 0.35 });
    const matBlue = new THREE.MeshStandardMaterial({ color: '#42b6ea', emissive: '#0a5b88', emissiveIntensity: 0.25, roughness: 0.4 });
    const matOrange = new THREE.MeshStandardMaterial({ color: '#ffac57', emissive: '#a94b1f', emissiveIntensity: 0.24, roughness: 0.4 });
    const matGlass = new THREE.MeshPhysicalMaterial({ color: '#edfaff', transparent: true, opacity: 0.25, metalness: 0, roughness: 0.08, side: THREE.DoubleSide });

    const fixture = new THREE.Group(); scene.add(fixture);
    const beam = new THREE.Group(); scene.add(beam);
    let state = null, angle = 0, speed = 0;
    const U = 0.04, BEAM_Y = 1.54;
    function mesh(geometry, material, parent, x = 0, y = 0, z = 0) {
      const item = new THREE.Mesh(geometry, material);
      item.position.set(x, y, z);
      item.castShadow = true;
      item.receiveShadow = true;
      parent.add(item);
      return item;
    }
    function labelTexture(text, color = '#f9fbff') {
      const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#101b2bcc'; ctx.roundRect(2, 2, 508, 124, 24); ctx.fill();
      ctx.font = 'bold 46px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
      ctx.fillText(text, 256, 65);
      const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    }
    function label(parent, text, x, y, z, width = 0.75, color = '#f9fbff') {
      const material = new THREE.SpriteMaterial({ map: labelTexture(text, color), transparent: true, depthTest: false });
      const sprite = new THREE.Sprite(material);
      sprite.position.set(x, y, z); sprite.scale.set(width, width / 4, 1);
      parent.add(sprite);
      return sprite;
    }
    function clear(group) {
      for (const child of [...group.children]) {
        child.traverse(obj => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material && !Array.isArray(obj.material) && ![matWood,matScale,matMetal,matDark,matRed,matBlue,matOrange,matGlass].includes(obj.material)) {
            obj.material.map?.dispose(); obj.material.dispose();
          }
        });
        group.remove(child);
      }
    }
    function arm(parent, x1, x2, material) {
      const length = Math.abs(x2 - x1);
      if (length < 0.01) return;
      mesh(new THREE.BoxGeometry(length, 0.025, 0.035), material, parent, (x1 + x2) / 2, 0.15, 0.17);
      for (const x of [x1, x2]) mesh(new THREE.SphereGeometry(0.042, 16, 12), material, parent, x, 0.15, 0.17);
    }
    function rebuild(next) {
      state = next;
      const s = state.setup;
      const pivotX = (s.pivot - 50) * U;
      clear(fixture); clear(beam);
      fixture.position.set(pivotX, 0, 0);
      const support = mesh(new THREE.CylinderGeometry(0.015, 0.47, 1.42, 4), matWood, fixture, 0, 0.76, 0);
      support.rotation.y = Math.PI / 4;
      mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.16, 32), matMetal, fixture, 0, 1.46, 0.01).rotation.x = Math.PI / 2;
      beam.position.set(pivotX, BEAM_Y, 0);
      const plank = mesh(new THREE.BoxGeometry(4.1, 0.13, 0.25), [matWood,matWood,matWood,matWood,matScale,matWood], beam, -pivotX, 0, 0);
      plank.receiveShadow = true;
      mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.31, 24), matMetal, beam, 0, 0, 0.07).rotation.x = Math.PI / 2;
      const loadX = (s.load - s.pivot) * U;
      const forceX = (s.force - s.pivot) * U;
      arm(beam, 0, loadX, matBlue); arm(beam, 0, forceX, matOrange);
      const mass = new THREE.Group(); mass.position.set(loadX, -0.08, 0); beam.add(mass);
      mesh(new THREE.TorusGeometry(0.047, 0.012, 8, 20), matMetal, mass, 0, -0.07, 0).rotation.x = Math.PI / 2;
      mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 12), matMetal, mass, 0, -0.18, 0);
      const h = 0.18 + s.mass * 0.06, radius = 0.14 + s.mass * 0.015;
      mesh(new THREE.CylinderGeometry(radius, radius, h, 40), matMetal, mass, 0, -0.31 - h / 2, 0);
      mesh(new THREE.CylinderGeometry(radius + 0.005, radius + 0.005, 0.03, 40), matDark, mass, 0, -0.31 - h, 0);
      label(mass, `${s.mass.toLocaleString('de-DE')} kg`, 0, -0.31 - h / 2, radius + 0.04, 0.54);
      const effort = new THREE.Group(); effort.position.set(forceX, s.direction === 'up' ? 0.1 : -0.1, 0); beam.add(effort);
      const shape = new THREE.Group(); effort.add(shape);
      if (s.direction === 'up') shape.scale.y = -1;
      mesh(new THREE.TorusGeometry(0.047, 0.012, 8, 20), matMetal, shape, 0, -0.05, 0).rotation.x = Math.PI / 2;
      mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.065, 28), matRed, shape, 0, -0.15, 0);
      mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.45, 28, 1, true), matGlass, shape, 0, -0.41, 0);
      const points = [];
      for (let i = 0; i <= 160; i++) {
        const t = i / 160;
        points.push(new THREE.Vector3(Math.cos(t * Math.PI * 24) * 0.03, -0.2 - t * 0.43, Math.sin(t * Math.PI * 24) * 0.03));
      }
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 160, 0.006, 6, false), matMetal, shape);
      mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.065, 28), matRed, shape, 0, -0.67, 0);
      const arrow = new THREE.Group(); effort.add(arrow);
      if (s.direction === 'up') arrow.scale.y = -1;
      mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 12), matOrange, arrow, 0, -0.82, 0.05);
      mesh(new THREE.ConeGeometry(0.045, 0.10, 20), matOrange, arrow, 0, -1.01, 0.05).rotation.z = Math.PI;
      if (next.force !== null) label(effort, `${next.force.toLocaleString('de-DE',{maximumFractionDigits:2})} N`, 0.3, s.direction === 'up' ? 0.45 : -0.43, 0.08, 0.75, '#ffdcaf');
    }
    const resize = new ResizeObserver(() => {
      const width = Math.max(1, mount.clientWidth), height = Math.max(1, mount.clientHeight);
      camera.aspect = width / height; camera.updateProjectionMatrix(); renderer.setSize(width, height, false);
    });
    resize.observe(mount);
    function update(event) { rebuild(event.detail); }
    window.addEventListener('lever-change', update);
    if (window.lever3dState) rebuild(window.lever3dState);
    const clock = new THREE.Clock();
    function frame() {
      requestAnimationFrame(frame);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (state) {
        const s = state.setup;
        const weight = s.mass * 9.81;
        const torque = weight * (s.load - s.pivot) + (s.direction === 'down' ? 1 : -1) * (state.force ?? 0) * (s.force - s.pivot);
        const target = -0.32 * Math.tanh(torque / (weight * 14 + 0.01));
        speed += (target - angle) * 40 * dt;
        speed *= Math.exp(-8 * dt);
        angle += speed * dt;
        beam.rotation.z = angle;
      }
      controls.update();
      renderer.render(scene, camera);
    }
    frame();
    mount.dataset.ready = 'true';
  } catch (error) {
    mount.textContent = 'Die 3D-Ansicht konnte auf diesem Gerät nicht gestartet werden. Die Werte und Aufgaben rechts bleiben nutzbar.';
    mount.classList.add('lever-stage-fallback');
    console.error('Hebel-3D:', error);
  }
}
