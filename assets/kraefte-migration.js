(()=>{'use strict';
  if(!location.hash.startsWith('#legacy='))return;
  let earned;
  try{earned=JSON.parse(decodeURIComponent(location.hash.slice(8)))}catch{return}
  if(!earned||typeof earned!=='object'||Array.isArray(earned))return;
  const points=Object.values(earned).reduce((sum,value)=>sum+(Number.isInteger(value)?value:0),0);
  if(!points)return;
  const card=document.createElement('div');card.className='card';card.style.border='2px solid #d59b23';
  const heading=document.createElement('h3');heading.textContent='Bisherige Punkte übernehmen';
  const info=document.createElement('p');info.textContent=`Dieses Gerät hat ${points} bisherige Übungs-XP gespeichert. Melde sie einmalig für dein persönliches Konto an. Nach Prüfung durch Frau Meyer werden die anerkannten Punkte zu Shop-XP.`;
  const button=document.createElement('button');button.type='button';button.className='primary';button.textContent='Punkte zur Übernahme anmelden';
  const feedback=document.createElement('p');feedback.setAttribute('role','status');
  const login=document.createElement('a');login.href='#bookAccount';login.textContent='Zum persönlichen Konto anmelden';login.style.display='none';
  button.onclick=async()=>{button.disabled=true;feedback.textContent='Übernahme wird gespeichert …';try{const result=await window.kraefteImport(earned);feedback.textContent=result.message;history.replaceState(null,'',location.pathname+location.search);button.remove()}catch(error){feedback.textContent=error.message;login.style.display='inline';login.onclick=e=>{e.preventDefault();document.getElementById('bookAccount').scrollIntoView()};button.disabled=false}};
  card.append(heading,info,button,feedback,login);
  const start=document.getElementById('start');start?.insertBefore(card,start.querySelector('.grid2'));
})();
