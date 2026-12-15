(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = (n, digits = 1) => n.toLocaleString('de-DE', { maximumFractionDigits: digits });

  // Velocity vectors: one drawing scale in all three lanes. 180 px = initial v;
  // the change is 60, 90 or 120 px. The resultant uses vector addition.
  let pushDirection = 'up';
  function updatePush() {
    const strength = Number($('pushStrength').value);
    const change = 40 * strength;
    const paths = {
      right: [`M330 165H${330 + change}`, `M145 260H${325 + change}`],
      left: [`M330 165H${330 - change}`, `M145 260H${325 - change}`],
      up: [`M330 165V${165 - change}`, `M145 260L325 ${260 - change}`]
    };
    $('pushArrow').setAttribute('d', paths[pushDirection][0]);
    $('newArrow').setAttribute('d', paths[pushDirection][1]);
    $('pushStrengthOut').textContent = ['schwach', 'mittel', 'stark'][strength - 1];
    $('pushLabel').textContent = 'v nachher = v vorher + Δv';
    $('pushResult').textContent = pushDirection === 'right' ?
      `Stoß nach rechts: Der neue Pfeil ist länger. Das Tempo nimmt zu.` :
      pushDirection === 'left' ?
      'Gegenstoß: Der neue Pfeil ist kürzer. Die Murmel rollt noch nach rechts.' :
      `Seitlicher Stoß: Die Richtung ändert sich. Der neue Pfeil ist schräg${strength === 1 ? ' und nur etwas länger' : ' und auch länger'}.`;
    document.querySelectorAll('[data-push]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.push === pushDirection)));
  }
  document.querySelectorAll('[data-push]').forEach(button => button.addEventListener('click', () => { pushDirection = button.dataset.push; updatePush(); }));
  $('pushStrength').addEventListener('input', updatePush);
  updatePush();

  // Characteristic specimen shapes and elastic/plastic response after release.
  let permanent = 0;
  const materials = {
    band: { name: 'Gummiband', behavior: 'elastic' },
    spring: { name: 'Stahlfeder', behavior: 'elastic' },
    sponge: { name: 'Schwamm', behavior: 'elastic' },
    clay: { name: 'Knetmasse', behavior: 'plastic', threshold: .05, retained: .92 },
    can: { name: 'Aludose', behavior: 'plastic', threshold: .3, retained: .7 },
    clip: { name: 'Büroklammer', behavior: 'plastic', threshold: .55, retained: .65 }
  };
  function deformShape(type, d, loaded) {
    const arrow = loaded ? '<path d="M260 28V62" stroke="#c75b34" stroke-width="6" marker-end="url(#deformHead)"/>' : '';
    if (type === 'band') {
      const w = 145 + d * 210, x = 260 - w / 2;
      return `<rect x="${x}" y="76" width="${w}" height="84" rx="42" fill="none" stroke="#6aab71" stroke-width="${14 - 5*d}"/><rect x="${x-13}" y="70" width="13" height="98" rx="5" fill="#718899"/><rect x="${x+w}" y="70" width="13" height="98" rx="5" fill="#718899"/>${loaded?`<path d="M${x-20} 119H${x-55}M${x+w+20} 119H${x+w+55}" stroke="#c75b34" stroke-width="5"/>`:''}`;
    }
    if (type === 'spring') {
      const len = 240 - 120*d, x = 260 - len/2;
      let path = `M${x} 122`;
      for (let i=1;i<15;i++) path += `L${x+len*i/15} ${i%2?93:151}`;
      path += `L${x+len} 122`;
      return `<rect x="${x-16}" y="80" width="15" height="85" rx="4" fill="#748998"/><rect x="${x+len+1}" y="80" width="15" height="85" rx="4" fill="#748998"/><path d="${path}" fill="none" stroke="#547c98" stroke-width="7" stroke-linejoin="round"/>${loaded?`<path d="M${x-55} 122H${x-22}M${x+len+55} 122H${x+len+22}" stroke="#c75b34" stroke-width="5"/>`:''}`;
    }
    if (type === 'sponge') {
      const h=100-57*d, y=190-h, w=185+18*d, x=260-w/2;
      let pores=''; for (let row=0;row<2;row++) for(let col=0;col<4;col++) pores+=`<ellipse cx="${x+34+col*38}" cy="${y+h*(.35+row*.3)}" rx="8" ry="${Math.max(3,8-5*d)}" fill="#c79b42" opacity=".55"/>`;
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#efc56e" stroke="#c7983d" stroke-width="3"/>${pores}${arrow}`;
    }
    if (type === 'clay') {
      const w=170+70*d,h=92-48*d,x=260-w/2,y=190-h;
      return `<path d="M${x} 190Q${x-7} ${y+34} ${x+20} ${y+14}Q260 ${y-8} ${x+w-20} ${y+12}Q${x+w+9} ${y+35} ${x+w} 190Z" fill="#cd8c81" stroke="#a76560" stroke-width="3"/>${arrow}`;
    }
    if (type === 'can') {
      const dent=35*d;
      return `<path d="M205 72Q260 60 315 72L315 ${115-dent}Q${315-dent} 125 315 ${137+dent}L315 188Q260 201 205 188Z" fill="#aebbc4" stroke="#728898" stroke-width="3"/><ellipse cx="260" cy="72" rx="55" ry="12" fill="#d5e0e5" stroke="#728898" stroke-width="3"/><ellipse cx="260" cy="188" rx="55" ry="11" fill="#8399a6"/><path d="M210 95H305M210 163H305" stroke="#e9f1f5" stroke-width="5" opacity=".7"/><text x="235" y="137" fill="#3e6172" font-size="20" font-weight="800">ALU</text>${loaded?'<path d="M405 126H335" stroke="#c75b34" stroke-width="6" marker-end="url(#deformHead)"/>':''}`;
    }
    const bend=56*d;
    return `<path d="M196 82V163Q196 185 220 185H330Q352 185 352 160L${352+bend} 88Q${352+bend} 66 ${330+bend} 66H258Q237 66 237 88V146Q237 164 257 164H305" fill="none" stroke="#8697a3" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>${loaded?'<path d="M432 36L385 69" stroke="#c75b34" stroke-width="6" marker-end="url(#deformHead)"/>':''}`;
  }
  function updateDeformation() {
    const type=$('material').value, info=materials[type], strength=Number($('deformForce').value)/100;
    const loaded=$('deform').getAttribute('aria-pressed')==='true';
    const d=loaded?strength:permanent;
    $('deformForceOut').textContent=Math.round(strength*100)+' %';
    $('deformScene').innerHTML=deformShape(type,d,loaded);
    $('deformResult').textContent=loaded ? `${info.name} ist belastet. Lass los und beobachte die Form.` : permanent>0 ? `${info.name} bleibt nach dem Loslassen verformt: plastisches Verhalten.` : `${info.name} hat nach dem Loslassen wieder seine Ausgangsform: elastisches Verhalten im Modell.`;
  }
  $('deform').addEventListener('click',()=>{
    const loaded=$('deform').getAttribute('aria-pressed')==='true', info=materials[$('material').value];
    if(loaded && info.behavior==='plastic') {
      const strength=Number($('deformForce').value)/100;
      if(strength>=info.threshold) permanent=Math.max(permanent,strength*info.retained);
    }
    $('deform').setAttribute('aria-pressed',String(!loaded));
    $('deform').textContent=loaded?'Belasten':'Loslassen';
    updateDeformation();
  });
  function resetSpecimen(){permanent=0;$('deform').setAttribute('aria-pressed','false');$('deform').textContent='Belasten';updateDeformation()}
  $('deformReset').addEventListener('click',resetSpecimen);
  $('material').addEventListener('change',resetSpecimen);
  $('deformForce').addEventListener('input',updateDeformation);
  updateDeformation();

  function updateForceArrow() {
    const size=Number($('forceSize').value),start={left:185,middle:255,right:325}[$('attack').value];
    const direction=$('forceDirection').value, dx={right:1,left:-1,up:0,down:0}[direction]*size*11,dy={right:0,left:0,up:-1,down:1}[direction]*size*11;
    const x=start+dx,y=130+dy;
    $('attackDot').setAttribute('cx',start);
    $('forceVector').setAttribute('d',`M${start} 130L${x} ${y}`);
    $('vectorHandle').setAttribute('cx',x);$('vectorHandle').setAttribute('cy',y);
    $('vectorLabel').setAttribute('x',Math.max(25,Math.min(430,x+12)));$('vectorLabel').setAttribute('y',Math.max(24,Math.min(255,y-14)));
    $('vectorLabel').textContent=`F = ${size} N`;$('forceSizeOut').textContent=size+' N';
    $('forceDescription').textContent=`Angriffspunkt: ${$('attack').selectedOptions[0].textContent} · Richtung: ${$('forceDirection').selectedOptions[0].textContent} · Betrag: ${size} N.`;
  }
  for(const id of ['attack','forceDirection','forceSize']) $(id).addEventListener('input',updateForceArrow);
  let dragging=false;
  $('vectorHandle').addEventListener('pointerdown',e=>{dragging=true;e.target.setPointerCapture(e.pointerId)});
  $('vectorHandle').addEventListener('pointermove',e=>{
    if(!dragging)return;
    const svg=$('forceSvg'),point=svg.createSVGPoint();point.x=e.clientX;point.y=e.clientY;
    const local=point.matrixTransform(svg.getScreenCTM().inverse());
    const start={left:185,middle:255,right:325}[$('attack').value],dx=local.x-start,dy=local.y-130;
    $('forceDirection').value=Math.abs(dx)>=Math.abs(dy)?(dx>=0?'right':'left'):(dy>=0?'down':'up');
    $('forceSize').value=String(Math.max(1,Math.min(10,Math.round(Math.max(Math.abs(dx),Math.abs(dy))/11))));
    updateForceArrow();
  });
  for(const event of ['pointerup','pointercancel']) $('vectorHandle').addEventListener(event,()=>{dragging=false});
  updateForceArrow();

  function updateMeter(){
    const grams=Number($('hang').value),newtons=grams/100,limit=Number($('meterRange').value),over=newtons>limit;
    $('hangOut').textContent=grams+' g';$('meterOut').textContent=over?'außerhalb des Messbereichs':`${fmt(newtons,0)} N`;
    $('meterFill').style.width=Math.min(100,newtons/limit*100)+'%';$('meterBar').dataset.scale=limit===10?'0      2,5      5      7,5      10 N':'0      5      10      15      20 N';
    $('meterFill').style.background=over?'#d35443':'';
    $('meterMessage').textContent=over?`Zu viel: ${newtons} N überschreiten den Messbereich von ${limit} N. Wähle einen größeren Federkraftmesser.`:`Messbereich 0–${limit} N: Die Anzeige ist ablesbar.`;
    const y=70+Math.min(newtons,limit)*4;
    let path='M260 45V58';for(let i=0;i<8;i++)path+=`L${i%2?278:242} ${62+i*(y-62)/8}`;path+=`L260 ${y}`;
    $('spring').setAttribute('d',path);$('meterNeedle').setAttribute('d',`M224 ${Math.min(144,y)}H296`);
    $('meterScaleText').setAttribute('y',Math.min(150,y+4));$('meterScaleText').textContent=over?'!':`${fmt(newtons,0)} N`;
    $('weight').setAttribute('y',Math.min(175,y+10));$('weightMassText').setAttribute('y',Math.min(202,y+37));$('weightMassText').textContent=`${grams} g`;
  }
  $('hang').addEventListener('input',updateMeter);$('meterRange').addEventListener('change',updateMeter);
  $('hangMinus').addEventListener('click',()=>{$('hang').value=Math.max(0,Number($('hang').value)-100);updateMeter()});
  $('hangPlus').addEventListener('click',()=>{$('hang').value=Math.min(2000,Number($('hang').value)+100);updateMeter()});
  updateMeter();

  function updateGravity(){
    const m=Number($('mass').value),a=Number($('planet').value),b=Number($('planetB').value);
    $('massOut').textContent=m+' kg';$('massRead').textContent=m+' kg';
    $('placeA').textContent=$('planet').selectedOptions[0].textContent.split(' ')[0];
    $('placeB').textContent=$('planetB').selectedOptions[0].textContent.split(' ')[0];
    $('weightRead').textContent=fmt(m*a)+' N';$('weightReadB').textContent=fmt(m*b)+' N';
    $('barA').style.width=(a/10*100)+'%';$('barB').style.width=(b/10*100)+'%';
  }
  for(const id of ['mass','planet','planetB'])$(id).addEventListener('input',updateGravity);
  updateGravity();

  let rollFrame=0;
  function rollModel(){const speed=Number($('startSpeed').value),mode=Number($('friction').value),a=[0,.45,1.0,2.0][mode];return {speed,mode,a,stop:a?speed*speed/(2*a):Infinity}}
  function rollReset(){cancelAnimationFrame(rollFrame);$('rollCart').setAttribute('transform','translate(0 0)');$('rollPath').setAttribute('d','M95 105H95');$('rollLabel').textContent='Start';const m=rollModel();$('frictionOut').textContent=['keine','gering','mittel','stark'][m.mode];$('startSpeedOut').textContent=fmt(m.speed)+' m/s';$('frictionResult').textContent=m.mode?`Im Modell liegt der berechnete Bremsweg bei etwa ${fmt(m.stop)} m. Starte den Wagen.`:'Ohne bremsende Kraft rollt der Wagen im Modell gleichförmig weiter.'}
  $('rollStart').addEventListener('click',()=>{
    rollReset();const m=rollModel(),start=performance.now();
    function frame(now){const t=(now-start)/1000,d=m.a?Math.min(m.stop,m.speed*t-.5*m.a*t*t):m.speed*t;const shown=Math.min(6.5,Math.max(0,d));const px=shown*60;
      $('rollCart').setAttribute('transform',`translate(${px} 0)`);$('rollPath').setAttribute('d',`M95 105H${95+px}`);$('rollLabel').textContent=`Rollweg: ${fmt(shown)} m`;
      if((m.a&&t>=m.speed/m.a)||shown>=6.5){$('frictionResult').textContent=m.a?(t>=m.speed/m.a?`Der Wagen hält nach etwa ${fmt(m.stop)} m an.`:`Der Wagen fährt aus dem Bild; der berechnete Bremsweg beträgt etwa ${fmt(m.stop)} m.`):'Der Wagen fährt über den sichtbaren Ausschnitt hinaus und würde im idealen Modell weiterrollen.';return}
      rollFrame=requestAnimationFrame(frame);
    }rollFrame=requestAnimationFrame(frame);
  });
  $('rollReset').addEventListener('click',rollReset);
  for(const id of ['friction','startSpeed'])$(id).addEventListener('input',rollReset);
  rollReset();

  let cartFrame=0;
  function resetCarts(){cancelAnimationFrame(cartFrame);$('cartGroupA').setAttribute('transform','translate(0 0)');$('cartGroupB').setAttribute('transform','translate(0 0)');$('cartSpring').style.display='';$('springPowerOut').textContent=['','schwach','mittel','stark'][Number($('springPower').value)];$('cartResult').textContent='Die Kräfte sind gleich groß und entgegengesetzt. Starte den Versuch und vergleiche die Wege.'}
  $('cartStart').addEventListener('click',()=>{resetCarts();const a=Number($('cartA').value),b=Number($('cartB').value),power=Number($('springPower').value),start=performance.now();$('cartSpring').style.display='none';
    function frame(now){const t=Math.min(1,(now-start)/1700),ease=1-(1-t)*(1-t),factor=power*26;const left=Math.min(105,factor/a)*ease,right=Math.min(105,factor/b)*ease;$('cartGroupA').setAttribute('transform',`translate(${-left} 0)`);$('cartGroupB').setAttribute('transform',`translate(${right} 0)`);if(t<1)cartFrame=requestAnimationFrame(frame);else $('cartResult').textContent=a===b?'Beide Wagen legen im Modell gleich große Wege zurück.':'Beide Kräfte waren gleich groß. Der leichtere Wagen hat seine Bewegung stärker geändert.'}cartFrame=requestAnimationFrame(frame);
  });
  $('cartReset').addEventListener('click',resetCarts);
  for(const id of ['cartA','cartB','springPower'])$(id).addEventListener('input',resetCarts);
  resetCarts();

  function updatePulley(){const n=Number($('ropes').value),load=Number($('pulleyLoad').value),height=Number($('liftHeight').value),y=Math.round(185-height*42),free=Math.round(205+n*height*13);
    $('pulleyLoadOut').textContent=load+' N';$('liftHeightOut').textContent=fmt(height)+' m';$('pullForce').textContent=fmt(load/n)+' N';$('pullWay').textContent=fmt(n*height)+' m';
    const rope=n===1?`M225 ${free} V65 A22 22 0 0 1 269 65 V${y+28}`:
      n===2?`M228 36 V${y} A22 22 0 0 0 272 ${y} V65 A22 22 0 0 1 316 65 V${free}`:
      `M185 36 V${y} A20 20 0 0 0 225 ${y} V65 A20 20 0 0 1 270 65 V${y} A20 20 0 0 0 315 ${y} V65 A20 20 0 0 1 360 65 V${free}`;
    const fixed=n===1?[[247,65]]:n===2?[[294,65]]:[[250,65],[340,65]];
    const moving=n===1?[]:n===2?[[250,y]]:[[205,y],[295,y]];
    const wheels=(centers,color,label)=>centers.map(([x,cy])=>`<circle cx="${x}" cy="${cy}" r="20" fill="${color}" stroke="#28445a" stroke-width="3"/><circle cx="${x}" cy="${cy}" r="5" fill="#e9f4f8"/><text x="${x}" y="${cy+4}" text-anchor="middle" fill="#fff" font-size="10" font-weight="800">${label}</text>`).join('');
    const blockY=y+37,blockX=n===4?185:n===2?210:223,blockW=n===4?130:82;
    $('pulleyScene').innerHTML=`<defs><marker id="pulleyArrow" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" refX="8" refY="4" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#b75030"/></marker></defs>
      <path d="M75 26H445" stroke="#425e74" stroke-width="9" stroke-linecap="round"/>
      <path d="${rope}" fill="none" stroke="#2389b5" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      ${wheels(fixed,'#315f82','F')}${wheels(moving,'#d58642','B')}
      <path d="M${blockX+blockW/2} ${blockY}V${y+14}" stroke="#465d6e" stroke-width="4"/>
      <rect x="${blockX}" y="${blockY}" width="${blockW}" height="35" rx="8" fill="#dd8d53" stroke="#83582d" stroke-width="2"/>
      <text x="${blockX+blockW/2}" y="${blockY+24}" text-anchor="middle" fill="#18354b" font-size="17" font-weight="800">${load} N</text>
      <path d="M${n===1?225:n===2?316:360} ${free-20}v30" stroke="#b75030" stroke-width="4" marker-end="url(#pulleyArrow)"/>
      <text x="390" y="255" fill="currentColor" font-size="13" font-weight="700">Zugende ↓</text>
      <text x="85" y="19" fill="currentColor" font-size="12" font-weight="700">feste Aufhängung</text>`;
  }
  for(const id of ['ropes','pulleyLoad','liftHeight'])$(id).addEventListener('input',updatePulley);
  updatePulley();

  function updateRamp(){const distance=Number($('rampLength').value),rise=100,run=Math.round(Math.sqrt(distance*distance-1)*88),x2=80+run,y2=225-rise,angle=Math.atan2(-rise,run)*180/Math.PI,middleX=(80+x2)/2,middleY=(225+y2)/2;
    const force=40/distance;
    $('rampScene').innerHTML=`<defs><marker id="rampArrow" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" refX="8" refY="4" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#c75b34"/></marker></defs>
      <path d="M35 228H485" stroke="#68899b" stroke-width="4"/><path d="M80 225L${x2} ${y2}L${x2} 225Z" fill="#dce7dc" stroke="#60816b" stroke-width="3"/>
      <path d="M80 225L${x2} ${y2}" stroke="#617866" stroke-width="8" stroke-linecap="round"/>
      <path d="M${x2+25} 225V${y2}" stroke="#ad7640" stroke-width="3" marker-end="url(#rampArrow)"/>
      <text x="${x2+31}" y="185" fill="currentColor" font-size="15" font-weight="700">h = 1 m</text>
      <g transform="translate(${middleX} ${middleY-19}) rotate(${angle})"><rect x="-25" y="-24" width="50" height="34" rx="5" fill="#79b1d0" stroke="#335d7e" stroke-width="2"/><text x="0" y="-2" text-anchor="middle" fill="#173a55" font-size="12" font-weight="800">Kiste</text><path d="M28 -8H80" stroke="#c75b34" stroke-width="4" marker-end="url(#rampArrow)"/></g>
      <text x="${middleX-35}" y="${middleY+42}" fill="currentColor" font-size="16" font-weight="800">s = ${distance} m</text>`;
    $('rampReadout').textContent=`Ideale Zugkraft: ${fmt(force)} N · Rampenweg: ${distance} m · Höhe: 1 m`;
  }
  $('rampLength').addEventListener('change',updateRamp);updateRamp();

  let slipPosition=.82,slipFrame=0;
  function drawSlip(){const degrees=Number($('slipAngle').value),angle=degrees*Math.PI/180,run=245*Math.cos(angle),rise=245*Math.sin(angle),endX=70+run,endY=245-rise;
    const alongX=70+run*slipPosition,alongY=245-rise*slipPosition,cx=alongX-23*Math.sin(angle),cy=alongY-23*Math.cos(angle);
    $('slipAngleOut').textContent=degrees+'°';
    $('slipScene').innerHTML=`<path d="M35 249H480" stroke="#718b96" stroke-width="4"/><path d="M70 245L${endX} ${endY}L${endX} 245Z" fill="#d9e5d8" stroke="#6e8b77" stroke-width="3"/>
      <path d="M70 245L${endX} ${endY}" stroke="#627d68" stroke-width="9" stroke-linecap="round"/>
      <g transform="translate(${cx} ${cy}) rotate(${-degrees})"><rect x="-25" y="-18" width="50" height="36" rx="5" fill="#79b1d0" stroke="#335d7e" stroke-width="2"/><text x="0" y="5" text-anchor="middle" fill="#18354b" font-size="13" font-weight="800">Klotz</text></g>
      <text x="75" y="275" fill="currentColor" font-size="15" font-weight="800">Winkel: ${degrees}°</text>`;
  }
  // The same contact surfaces are used throughout. Re-arm only below the threshold.
  const staticFriction=0.5;
  function adjustSlip(){
    const degrees=Number($('slipAngle').value);
    const slides=Math.tan(degrees*Math.PI/180)>staticFriction;
    if(!slides){
      cancelAnimationFrame(slipFrame);slipFrame=0;slipPosition=.82;
      $('slipResult').textContent='Bei '+degrees+'° bleibt der Klotz liegen.';
    }else{
      $('slipResult').textContent='Bei '+degrees+'° reicht die Haftreibung nicht aus. Der Klotz rutscht.';
      if(!slipFrame && slipPosition===.82){
        const start=performance.now();
        function slide(now){
          const t=Math.min(1,(now-start)/1050);
          slipPosition=.82-.71*t*t;drawSlip();
          slipFrame=t<1?requestAnimationFrame(slide):0;
        }
        slipFrame=requestAnimationFrame(slide);
      }
    }
    drawSlip();
  }
  $('slipAngle').addEventListener('input',adjustSlip);
  adjustSlip();

  // Two squares represent one centimetre within this drawing, regardless of
  // the physical size of the screen on which it is displayed.
  const drawCases={
    one:{force:4,perCm:1,direction:'right',squares:8,block:[140,140],instruction:'A: Zeichne am rechten Rand des Klotzes eine Kraft von 4 N nach rechts.',solution:'4 N ÷ 1 N/cm = 4 cm. Das sind 8 Kästchen nach rechts.'},
    ten:{force:30,perCm:10,direction:'up',squares:6,block:[180,160],instruction:'B: Zeichne an der Oberseite des Klotzes eine Kraft von 30 N nach oben.',solution:'30 N ÷ 10 N/cm = 3 cm. Das sind 6 Kästchen nach oben.'},
    left:{force:6,perCm:2,direction:'left',squares:6,block:[200,140],instruction:'C: Zeichne am linken Rand des Klotzes 6 N nach links. Maßstab: 1 cm = 2 N.',solution:'6 N ÷ 2 N/cm = 3 cm. Das sind 6 Kästchen nach links.'},
    down:{force:5,perCm:5,direction:'down',squares:2,block:[170,120],instruction:'D: Zeichne an der Unterseite des Klotzes 5 N nach unten. Maßstab: 1 cm = 5 N.',solution:'5 N ÷ 5 N/cm = 1 cm. Das sind 2 Kästchen nach unten.'},
    up:{force:15,perCm:5,direction:'up',squares:6,block:[180,160],instruction:'E: Zeichne an der Oberseite des Klotzes 15 N nach oben. Maßstab: 1 cm = 5 N.',solution:'15 N ÷ 5 N/cm = 3 cm. Das sind 6 Kästchen nach oben.'}
  };
  let drawCase='one',drawPoint=null,drawing=false,drawSolutionOpened=false;
  const drawStart={x:200,y:160};
  function drawRender(){
    $('drawArrow').setAttribute('d',drawPoint?`M${drawStart.x} ${drawStart.y}L${drawPoint.x} ${drawPoint.y}`:'');
    $('drawEnd').setAttribute('cx',drawPoint?.x??drawStart.x);
    $('drawEnd').setAttribute('cy',drawPoint?.y??drawStart.y);
    $('drawEnd').setAttribute('opacity',drawPoint?'1':'0');
  }
  function drawSetCase(id){
    const c=drawCases[id];if(!c)return;
    drawCase=id;drawPoint=null;drawing=false;drawSolutionOpened=false;
    $('drawInstruction').textContent=c.instruction;
    $('drawSolutionText').textContent=c.solution;
    $('drawSolution').open=false;
    $('drawFeedback').textContent='';$('drawFeedback').className='feedback';
    $('drawBlock').setAttribute('x',c.block[0]);
    $('drawBlock').setAttribute('y',c.block[1]);
    $('drawBlockText').setAttribute('x',c.block[0]+10);
    $('drawBlockText').setAttribute('y',c.block[1]+26);
    document.querySelectorAll('[data-draw-case]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.drawCase===id)));
    drawRender();
  }
  function drawLocal(e){
    const svg=$('drawSvg'),point=svg.createSVGPoint();point.x=e.clientX;point.y=e.clientY;
    return point.matrixTransform(svg.getScreenCTM().inverse());
  }
  function drawSnap(point){
    const x=Math.max(20,Math.min(480,drawStart.x+Math.round((point.x-drawStart.x)/20)*20));
    const y=Math.max(20,Math.min(220,drawStart.y+Math.round((point.y-drawStart.y)/20)*20));
    drawPoint={x,y};drawRender();
  }
  $('drawSvg').addEventListener('pointerdown',e=>{
    const p=drawLocal(e);
    if(Math.hypot(p.x-drawStart.x,p.y-drawStart.y)>16){
      $('drawFeedback').className='feedback no';$('drawFeedback').textContent='Beginne am schwarzen Angriffspunkt.';return;
    }
    drawing=true;drawPoint={...drawStart};drawRender();e.currentTarget.setPointerCapture(e.pointerId);
    $('drawFeedback').textContent='';$('drawFeedback').className='feedback';
  });
  $('drawSvg').addEventListener('pointermove',e=>{if(drawing)drawSnap(drawLocal(e))});
  for(const event of ['pointerup','pointercancel'])$('drawSvg').addEventListener(event,e=>{if(drawing){drawSnap(drawLocal(e));drawing=false}});
  $('drawSvg').addEventListener('keydown',e=>{
    const steps={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]};
    if(!steps[e.key])return;e.preventDefault();
    const p=drawPoint||drawStart;drawSnap({x:p.x+steps[e.key][0],y:p.y+steps[e.key][1]});
  });
  $('drawReset').addEventListener('click',()=>{drawPoint=null;drawRender();$('drawFeedback').textContent='Pfeil gelöscht. Beginne wieder am schwarzen Punkt.';$('drawFeedback').className='feedback info'});
  $('drawCheck').addEventListener('click',async()=>{
    const fb=$('drawFeedback'),c=drawCases[drawCase];
    if(!drawPoint||Math.hypot(drawPoint.x-drawStart.x,drawPoint.y-drawStart.y)<1){fb.className='feedback no';fb.textContent='Zeichne zuerst einen Pfeil vom schwarzen Punkt aus.';return}
    const dx=(drawPoint.x-drawStart.x)/20,dy=(drawPoint.y-drawStart.y)/20;
    const direction=c.direction==='right'?dx>0&&dy===0:c.direction==='left'?dx<0&&dy===0:c.direction==='up'?dy<0&&dx===0:dy>0&&dx===0;
    const squares=c.direction==='right'||c.direction==='left'?Math.abs(dx):Math.abs(dy);
    if(!direction){fb.className='feedback no';fb.textContent='Die Richtung stimmt noch nicht: Zeichne vom schwarzen Punkt aus '+({right:'nach rechts',left:'nach links',up:'nach oben',down:'nach unten'}[c.direction])+'.';return}
    if(squares!==c.squares){fb.className='feedback no';fb.textContent=`Die Richtung stimmt. Dein Pfeil ist ${squares} Kästchen lang. Rechne zuerst Newton in Zentimeter und dann Zentimeter in Kästchen um.`;return}
    fb.className='feedback ok';fb.textContent=`Richtig! ${c.force} N entsprechen ${c.squares/2} cm und damit ${c.squares} Kästchen. Der Pfeil beginnt am markierten Angriffspunkt.`;
    if(!drawSolutionOpened){const result=await window.kraefteAward?.('draw-'+drawCase,{x:drawPoint.x,y:drawPoint.y});if(result?.message)fb.textContent+=' '+result.message}
  });
  $('drawSolution').addEventListener('toggle',event=>{if(event.target.open){drawSolutionOpened=true;window.kraefteReveal?.('draw-'+drawCase)}});
  document.querySelectorAll('[data-draw-case]').forEach(b=>b.addEventListener('click',()=>drawSetCase(b.dataset.drawCase)));
  drawSetCase('one');

  let gapSolutionOpened=false;
  $('gapSolution').addEventListener('toggle',e=>{if(e.target.open){gapSolutionOpened=true;window.kraefteReveal?.('kraftwissen-luecken')}});
  $('gapCheck').addEventListener('click',async()=>{
    const gaps=[...document.querySelectorAll('[data-gap]')];
    const clean=s=>s.trim().toLocaleLowerCase('de-DE').replace(/\s+/g,' ');
    const wrong=gaps.map((field,i)=>{
      const answer=clean(field.value).replace(/\s/g,'');
      const expected=clean(field.dataset.gap).replace(/\s/g,'');
      const good=answer===expected||(expected==='federkraftmesser'&&answer==='federmesser')||(expected==='pfeile'&&answer==='pfeil');
      field.style.borderColor=good?'var(--good)':'var(--bad)';
      return good?null:i+1;
    }).filter(Boolean);
    const fb=$('gapFeedback');
    if(wrong.length){fb.className='feedback no';fb.textContent=`Prüfe noch die Lücken ${wrong.join(', ')}. Nutze den Infotext und die Wortbank.`;return}
    fb.className='feedback ok';fb.textContent='Alle Lücken stimmen.';
    if(!gapSolutionOpened){const result=await window.kraefteAward?.('kraftwissen-luecken',{gaps:gaps.map(field=>field.value)});if(result?.message)fb.textContent+=' '+result.message}
  });

  const profileIds=['newtonName','newtonYears','newtonJobs','newtonFindings','newtonApple'];
  const profileKey='kraefte7-v1-newton-profile';
  try{const saved=JSON.parse(localStorage.getItem(profileKey)||'{}');for(const id of profileIds)$(id).value=saved[id]||''}catch{}
  for(const id of profileIds)$(id).addEventListener('input',()=>{
    try{localStorage.setItem(profileKey,JSON.stringify(Object.fromEntries(profileIds.map(key=>[key,$(key).value]))))}catch{}
  });
  $('newtonCheck').addEventListener('click',()=>{
    const name=$('newtonName').value.toLocaleLowerCase('de-DE');
    const years=$('newtonYears').value;
    const jobs=$('newtonJobs').value.toLocaleLowerCase('de-DE');
    const findings=$('newtonFindings').value.toLocaleLowerCase('de-DE');
    const apple=$('newtonApple').value.toLocaleLowerCase('de-DE');
    const missing=[];
    if(!/newton/.test(name))missing.push('Name');
    if(!/(1642|1643)/.test(years)||!/1727/.test(years))missing.push('Lebenszeit');
    if(!/(physik|mathemat)/.test(jobs))missing.push('Berufe');
    if(!/(bewegung|trägheit|traegheit|kraftgesetz)/.test(findings))missing.push('Bewegungsgesetze');
    if(!/(gravitation|schwerkraft|anziehung)/.test(findings))missing.push('Gravitation');
    if(!/(licht|farbe|prisma|optik)/.test(findings))missing.push('Licht und Farben');
    if(!/(apfel|baum|fall)/.test(apple)||!/(mond|erde|anziehung|gravitation)/.test(apple))missing.push('Bedeutung der Apfelgeschichte');
    const fb=$('newtonFeedback');fb.className='feedback info';
    fb.textContent=missing.length?`Ergänze oder überprüfe: ${missing.join(', ')}. Die Rückmeldung erkennt nur Stichwörter.`:'Alle gesuchten Themen sind erwähnt. Vergleiche deine Erklärungen mit dem Beispiel-Steckbrief; Stichwörter allein beweisen noch keine richtige Erklärung.';
  });

  function updateConnection(){
    const force=Number($('connectForce').value),mass=Number($('connectMass').value),time=Number($('connectTime').value);
    const acceleration=force/mass,delta=acceleration*time;
    $('connectForceOut').textContent=force+' N';
    $('connectMassOut').textContent=mass+' kg';
    $('connectTimeOut').textContent=time+' s';
    $('connectA').textContent=fmt(acceleration,2)+' m/s²';
    $('connectDelta').textContent=fmt(delta,2)+' m/s';
    $('connectSentence').textContent=`${force} N · ${time} s = ${mass} kg · ${fmt(delta,2)} m/s.`;
  }
  for(const id of ['connectForce','connectMass','connectTime'])$(id).addEventListener('input',updateConnection);
  updateConnection();

  const screenshotRevealed=new Set();
  for(const id of [1,3,4,5,6,7,9]){
    $("sq"+id).querySelector('details').addEventListener('toggle',e=>{if(e.target.open){screenshotRevealed.add(id);window.kraefteReveal?.('screenshot-q'+id)}});
  }
  async function screenshotFeedback(id,good,message,answer){
    const fb=$("sq"+id).querySelector('.feedback');
    fb.className='feedback '+(good?'ok':'no');fb.textContent=message;
    if(good&&!screenshotRevealed.has(id)){const result=await window.kraefteAward?.('screenshot-q'+id,answer);if(result?.message)fb.textContent+=' '+result.message}
  }
  document.querySelectorAll('[data-sq-check]').forEach(button=>button.addEventListener('click',()=>{
    const id=Number(button.dataset.sqCheck);
    if(id===1){
      const answer=$('sq1text').value.toLocaleLowerCase('de-DE'),fb=$('sq1').querySelector('.feedback');
      const found=[];const missing=[];
      for(const [label,pattern] of [['Einwirkung zwischen Körpern',/einwirk|wechselwirk|drück|zieh|stoß|stoss/],['Änderung der Bewegung',/beweg|tempo|geschwind|richtung|beschleun|brems/],['Verformung',/verform|form|delle|dehn|bieg/]]){
        (pattern.test(answer)?found:missing).push(label);
      }
      fb.className='feedback info';
      fb.textContent=answer.trim()?`Erkannt: ${found.join(', ')||'noch kein fachlicher Gedanke'}. ${missing.length?'Ergänze: '+missing.join(', ')+'.':'Alle gesuchten Gedanken sind erwähnt. Prüfe mit der Beispielantwort, ob deine Erklärung insgesamt stimmt.'}`:'Schreibe zuerst deine eigene Erklärung.';
      return;
    }
    if(id===3){
      const parts=[[$('sq3a').value,'Wechselwirkung'],[$('sq3b').value,'zwei Körper'],[$('sq3c').value,'Wirkung']];
      const good=parts[0][0]==='wechselwirkung'&&parts[1][0]==='zwei'&&parts[2][0]==='wirkung';
      screenshotFeedback(3,good,good?'Der Satz ist fachlich richtig.':'Prüfe, ob Kräfte zwischen Körpern wirken und was sie verändern können.',{a:$('sq3a').value,b:$('sq3b').value,c:$('sq3c').value});return;
    }
    if(id===4){
      const good=$('sq4name').value.trim().toLocaleLowerCase('de-DE')==='newton'&&$('sq4symbol').value.trim()==='N';
      screenshotFeedback(4,good,good?'Name und Einheitenzeichen stimmen.':'Prüfe den Namen der Einheit und das große Einheitenzeichen.',{name:$('sq4name').value,symbol:$('sq4symbol').value});return;
    }
    if(id===5){
      const selected=[...document.querySelectorAll('[data-force-choice]')].filter(box=>box.checked).map(box=>box.dataset.forceChoice).sort();
      const expected=['gewicht','reibung','auftrieb','feder','magnet'].sort();
      const good=selected.length===expected.length&&selected.every((x,i)=>x===expected[i]);
      screenshotFeedback(5,good,good?'Alle fünf Kraftarten sind richtig markiert.':`Du hast ${selected.length} von fünf gesuchten Beispielen markiert. Prüfe, ob Masse oder Tempo selbst Kräfte sind.`,{selected});return;
    }
    if(id===6){
      const wrong=[['sq6a','Ball','tempo'],['sq6b','Fahrrad','richtung'],['sq6c','Knete','form']].filter(([field,,answer])=>$(field).value!==answer).map(([,label])=>label);
      screenshotFeedback(6,!wrong.length,wrong.length?'Prüfe die Wirkung bei: '+wrong.join(', ')+'.':'Alle drei Wirkungen sind richtig zugeordnet.',{a:$('sq6a').value,b:$('sq6b').value,c:$('sq6c').value});return;
    }
    if(id===7){
      const good=$('sq7pair').value==='wand'&&$('sq7amount').value==='gleich'&&$('sq7body').value==='verschiedene';
      screenshotFeedback(7,good,good?'Das ist ein Wechselwirkungspaar: gleiche Stärke, entgegengesetzte Richtung, verschiedene Körper.':'Prüfe besonders, auf welche Körper die beiden Kräfte wirken. Kräftegleichgewicht und Wechselwirkung sind verschieden.',{pair:$('sq7pair').value,amount:$('sq7amount').value,body:$('sq7body').value});
      return;
    }
    if(id===9){
      const raw=$('sq9answer').value.trim().replace(',','.'),value=raw===''?NaN:Number(raw);
      const formula=document.querySelector('input[name="sq9formula"]:checked')?.value==='right',number=Number.isFinite(value)&&Math.abs(value-4)<.01;
      screenshotFeedback(9,formula&&number,formula&&number?'Formel und Ergebnis stimmen: 4 N.':!formula?'Stelle F · Δt = m · Δv zuerst nach F um.':'Die Formel stimmt. Prüfe deinen Zahlenwert in Newton.',{formula:document.querySelector('input[name="sq9formula"]:checked')?.value,number:$('sq9answer').value});
    }
  }));
})();
