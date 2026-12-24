/* Knockout Circle — the trophy at the centre of the circle (Three.js).
   An original design: the rounds you fall through become nested gold rings that
   turn like a gyroscope, and line up into the circle when a champion is crowned.
   Real geometry drawn at device resolution, so it is sharp at any distance. */
window.KC_TROPHY = (() => {
  function create(canvas) {
    if (!window.THREE) return null;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    } catch (e) { return null; }
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    const FOV = 24, DIST = 9;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, .1, 40);
    camera.position.set(0, .35, DIST);
    camera.lookAt(0, 0, 0);
    const worldHeight = 2 * DIST * Math.tan((FOV * Math.PI) / 360);

    /* a small photo studio for the metal to reflect: dark room, a few softboxes */
    const studio = new THREE.Scene();
    const room = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0x120d06, side: THREE.BackSide }));
    studio.add(room);
    const softbox = (w, h, x, y, z, tint, power) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      m.material.color.set(tint).multiplyScalar(power);
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      studio.add(m);
    };
    softbox(2.2, 7, -6, 1, 3, 0xfff1d0, 9);
    softbox(1.2, 7, 6.4, 0, 2, 0xffe2a8, 7);
    softbox(7, 1.6, 0, 7, 1, 0xffffff, 8);
    softbox(5, 2.4, 1, -6, 3, 0xb56a12, 2.4);
    softbox(1, 5, 2.5, 1, 8, 0xffffff, 2.2);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(studio, .03).texture;
    pmrem.dispose();

    const gold = new THREE.MeshStandardMaterial({ color: 0xf0b83a, metalness: 1, roughness: .17, envMapIntensity: 1.25 });
    const satin = new THREE.MeshStandardMaterial({ color: 0xd99a22, metalness: 1, roughness: .36, envMapIntensity: 1.1 });
    const stone = new THREE.MeshStandardMaterial({ color: 0x0f1512, metalness: .25, roughness: .22, envMapIntensity: .9 });

    const trophy = new THREE.Group();
    scene.add(trophy);
    const add = (geo, mat, parent = trophy) => { const m = new THREE.Mesh(geo, mat); parent.add(m); return m; };
    const lathe = (points) => new THREE.LatheGeometry(new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(90), 96);

    // plinth, foot and a stem that flares up into the cradle
    const plinth = add(new THREE.CylinderGeometry(.5, .56, .3, 96), stone); plinth.position.y = -1.36;
    const band = add(new THREE.TorusGeometry(.515, .022, 14, 120), gold); band.rotation.x = Math.PI / 2; band.position.y = -1.2;
    add(lathe([[.47, -1.21], [.4, -1.15], [.22, -1.04], [.12, -.86], [.085, -.66], [.1, -.5], [.19, -.4], [.12, -.33], [.1, -.27]]), gold);
    const collar = add(new THREE.TorusGeometry(.17, .03, 14, 90), satin); collar.rotation.x = Math.PI / 2; collar.position.y = -.41;

    const head = new THREE.Group();
    head.position.y = .52;
    trophy.add(head);
    const yoke = add(new THREE.TorusGeometry(.8, .042, 20, 140, Math.PI), gold, head);
    yoke.rotation.z = Math.PI;
    [-1, 1].forEach((s) => { const cap = add(new THREE.SphereGeometry(.075, 32, 24), gold, head); cap.position.set(.8 * s, .02, 0); });

    const RINGS = [
      { r: .72, t: .026, axis: [1, .15, 0], speed: .34, mat: gold },
      { r: .59, t: .024, axis: [.25, 1, .1], speed: -.46, mat: satin },
      { r: .46, t: .022, axis: [1, -.4, .3], speed: .6, mat: gold },
      { r: .33, t: .02, axis: [-.3, 1, .4], speed: -.78, mat: satin },
    ].map((d, i) => {
      const mesh = add(new THREE.TorusGeometry(d.r, d.t, 18, 150), d.mat, head);
      return { ...d, mesh, axis: new THREE.Vector3(...d.axis).normalize(), phase: i * 1.1 + .6 };
    });
    const core = add(new THREE.IcosahedronGeometry(.17, 1), new THREE.MeshStandardMaterial({
      color: 0xffcf58, metalness: 1, roughness: .2, flatShading: true, emissive: 0x7a4a00, emissiveIntensity: .35, envMapIntensity: 1.4,
    }), head);

    const HEIGHT = 2.95; // plinth to the top ring, in world units
    const flat = new THREE.Quaternion();
    let size = 0;
    return {
      resize(px, dpr) {
        if (px === size) return;
        size = px;
        renderer.setPixelRatio(dpr);
        renderer.setSize(px, px, false);
      },
      /* px: height on screen · align 0 = tumbling gyroscope, 1 = one flat circle */
      render({ px, time, align = 0, tiltX = 0, tiltY = 0 }) {
        trophy.scale.setScalar((px / size) * (worldHeight / HEIGHT));
        trophy.position.y = trophy.scale.x * .1;
        trophy.rotation.set(tiltX, tiltY + Math.sin(time * .35) * .22 * (1 - align), 0);
        RINGS.forEach((ring) => {
          ring.mesh.quaternion.setFromAxisAngle(ring.axis, ring.phase + time * ring.speed);
          if (align > 0) ring.mesh.quaternion.slerp(flat, align);
        });
        core.rotation.set(time * .4, time * .55, 0);
        renderer.render(scene, camera);
      },
    };
  }
  return { create };
})();
