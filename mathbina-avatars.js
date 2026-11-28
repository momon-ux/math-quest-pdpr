(() => {
  const styles = Object.freeze({
    builder: {skin:0xbe7956, outfit:0x176c9e, accent:0xffc547, dark:0x244354},
    designer: {skin:0xae6a45, outfit:0x177d72, accent:0x54d6b5, dark:0x244553},
    agent: {skin:0xe0a983, outfit:0x58459a, accent:0xeaa75b, dark:0x37264e},
    robot: {skin:0x94c9e2, outfit:0x346d95, accent:0x85fff2, dark:0x203b59}
  });
  const legacy = new Map([
    ['👷‍♂️','builder'], ['🧕','designer'], ['🦸‍♂️','agent'], ['🤖','robot']
  ]);
  const thumbnails = new Map();
  const models = new Map();
  const materials = new Map();
  let stage;
  let unavailable = false;
  let animated;
  let animationFrame;
  let lastPaint = 0;

  const keyFor = value => Object.hasOwn(styles,value) ? value : legacy.get(value) || 'builder';

  function startRenderer() {
    if (stage) return stage;
    if (!window.THREE || unavailable) return null;
    const T = window.THREE;
    try {
      const renderer = new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
      renderer.setSize(160,160,false);
      renderer.setClearColor(0xffffff,0);
      renderer.outputColorSpace = T.SRGBColorSpace;
      const scene = new T.Scene();
      scene.add(new T.HemisphereLight(0xe7f7ff,0x555383,2.25));
      const sun = new T.DirectionalLight(0xffecd7,2.4);
      sun.position.set(3,5,5);
      scene.add(sun);
      const rim = new T.DirectionalLight(0xa2f4ff,1.8);
      rim.position.set(-3,1,-4);
      scene.add(rim);
      const camera = new T.OrthographicCamera(-1.23,1.23,1.23,-1.23,.1,30);
      camera.position.set(1.4,1.3,6);
      camera.lookAt(0,0,0);
      stage = {renderer,scene,camera};
      return stage;
    } catch {
      unavailable = true;
      return null;
    }
  }

  function makeAvatar(key) {
    const T = window.THREE;
    const style = styles[key];
    const model = new T.Group();

    function piece(geometry, color, x, y, z) {
      if (!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color,roughness:.52}));
      const mesh = new T.Mesh(geometry,materials.get(color));
      mesh.position.set(x,y,z);
      model.add(mesh);
      return mesh;
    }
    function orb(color,x,y,z,rx,ry,rz) {
      const mesh = piece(new T.SphereGeometry(1,18,12),color,x,y,z);
      mesh.scale.set(rx,ry,rz);
      return mesh;
    }
    const box = (color,x,y,z,w,h,d) => piece(new T.BoxGeometry(w,h,d),color,x,y,z);
    const cylinder = (color,x,y,z,top,bottom,height) => piece(new T.CylinderGeometry(top,bottom,height,24),color,x,y,z);

    orb(style.dark,0,-1.01,0,.68,.09,.42);
    orb(style.outfit,0,-.67,0,.51,.37,.32);
    for (const side of [-1,1]) {
      const shoulder=orb(style.outfit,side*.44,-.68,.01,.18,.26,.21);
      shoulder.rotation.z=side*.34;
      orb(style.accent,side*.36,-.61,.16,.10,.12,.06);
    }
    orb(style.dark,0,-.43,.08,.28,.13,.26);
    orb(style.accent,0,-.67,.3,.12,.12,.045);
    orb(0xf2fbff,0,-.657,.334,.057,.05,.022);

    if (key === 'robot') {
      box(style.skin,0,.23,0,.85,.72,.64);
      box(style.dark,0,.25,.348,.69,.51,.065);
      box(style.outfit,0,.57,0,.73,.13,.66);
      for (const side of [-1,1]) {
        orb(style.outfit,side*.47,.22,0,.12,.19,.22);
        orb(style.accent,side*.17,.29,.39,.083,.085,.027);
      }
      box(style.accent,0,.068,.39,.21,.037,.027);
      cylinder(style.dark,.26,.75,0,.026,.042,.28);
      orb(style.accent,.26,.92,0,.087,.087,.087);
      return model;
    }

    if (key==='designer') {
      orb(style.dark,0,.25,-.045,.51,.63,.43);
      orb(style.accent,0,.37,-.03,.49,.54,.44);
      orb(style.outfit,0,-.19,.01,.43,.26,.34);
    }
    for (const side of [-1,1]) {
      if(key!=='designer')orb(style.skin,side*.397,.18,.05,.103,.124,.115);
    }
    orb(style.skin,0,.24,.078,.41,.47,.35);
    orb(style.skin,0,.108,.418,.075,.066,.057);
    for (const side of [-1,1]) {
      orb(0x382c3a,side*.15,.251,.396,.054,.075,.035);
      orb(0xfff7e0,side*.15-.013,.274,.424,.016,.018,.011);
      const brow=orb(style.dark,side*.15,.352,.387,.068,.019,.023);
      brow.rotation.z=side*.12;
    }
    const smile = new T.QuadraticBezierCurve3(
      new T.Vector3(-.085,.007,.403),new T.Vector3(0,-.072,.421),new T.Vector3(.085,.007,.403)
    );
    piece(new T.TubeGeometry(smile,12,.015,6,false),0x713b43,0,0,0);

    if (key==='builder') {
      const helmet=piece(new T.SphereGeometry(.46,24,13,0,Math.PI*2,0,Math.PI/2),style.accent,0,.46,.01);
      helmet.scale.y=.83;
      const brim=cylinder(0xf1a524,0,.46,.08,.51,.51,.07);
      brim.scale.z=.84;
      orb(0xffed99,0,.67,.25,.07,.10,.07);
      for (const side of [-1,1]) box(0xf5d778,side*.27,-.67,.274,.072,.49,.046);
    } else if (key==='designer') {
      orb(style.accent,0,.65,.16,.37,.13,.30);
      const fold=orb(style.accent,.329,-.27,.157,.19,.31,.23);
      fold.rotation.z=.36;
      orb(0xffdf76,.31,-.15,.372,.053,.054,.029);
    } else {
      orb(style.dark,0,.57,.045,.43,.235,.326);
      const sweep = orb(0x7357b2,-.12,.660,.21,.35,.143,.255);
      sweep.rotation.z=.26;
      for (const side of [-1,1]) {
        orb(0xf8c98c,side*.172,.433,.369,.119,.084,.055);
        orb(0x335886,side*.172,.433,.407,.076,.058,.031);
      }
    }
    return model;
  }

  function render(key, angle) {
    if(!startRenderer()) return null;
    if(!models.has(key)) models.set(key,makeAvatar(key));
    const model=models.get(key);
    model.rotation.y=angle;
    stage.scene.add(model);
    stage.renderer.render(stage.scene,stage.camera);
    stage.scene.remove(model);
    return stage.renderer.domElement;
  }

  function portrait(element,value) {
    if (!element) return;
    const key = keyFor(value);
    if (element.dataset.avatarModel === key) return;
    element.dataset.avatarModel=key;
    if (!thumbnails.has(key)) {
      const canvas = render(key,-.18);
      if (canvas) thumbnails.set(key,canvas.toDataURL('image/png'));
    }
    if (thumbnails.has(key)) {
      const image=document.createElement('img');
      image.src=thumbnails.get(key);
      image.alt='';
      image.draggable=false;
      element.replaceChildren(image);
    } else {
      element.textContent='👤';
    }
  }

  function preview(canvas,value) {
    animated = {canvas,key:keyFor(value)};
    lastPaint = 0;
    if (!animationFrame) drawPreview(performance.now());
  }

  function drawPreview(time) {
    animationFrame = null;
    if (!animated?.canvas.getClientRects().length || document.visibilityState==='hidden') return;
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!lastPaint || time-lastPaint>=32) {
      lastPaint=time;
      const source = render(animated.key,reduceMotion ? -.15 : Math.sin(time/1150)*.48);
      const surface = animated.canvas.getContext('2d');
      surface.clearRect(0,0,animated.canvas.width,animated.canvas.height);
      if (!source) return;
      surface.drawImage(source,0,0,animated.canvas.width,animated.canvas.height);
    }
    if (!reduceMotion) animationFrame=requestAnimationFrame(drawPreview);
  }

  window.MathBinaAvatars = {keyFor,portrait,preview};
})();
