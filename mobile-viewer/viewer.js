import {ExercisePlayer} from '../web/src/player/index.ts'
const el=id=>document.getElementById(id)
function notify(message){window.ReactNativeWebView?.postMessage(message)}
const fail=()=>notify('failed')
window.addEventListener('error',fail)
window.addEventListener('unhandledrejection',fail)
async function start(){
 const {move,assets,reduced}=JSON.parse(el('payload').textContent)
 el('payload').remove()
 el('credits').textContent=LICENSE_TEXT
 const urls=new Map()
 function local(path){
   if(!Object.hasOwn(assets,path))throw Error('Unknown asset')
   if(!urls.has(path)){
     const bytes=Uint8Array.from(atob(assets[path]),c=>c.charCodeAt(0))
     urls.set(path,URL.createObjectURL(new Blob([bytes],{type:path.endsWith('.jpg')?'image/jpeg':'application/octet-stream'})))
   }
   return urls.get(path)
 }
 const request=window.fetch.bind(window)
 window.fetch=(path,options)=>request(local(path),options)
 const canvas=document.querySelector('canvas')
 canvas.addEventListener('webglcontextlost',fail)
 function select(i){
  player.select(i)
  Array.from(el('muscles').children).forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)))
 }
 const player=new ExercisePlayer(canvas,{data:'data',trainingKit:true,twoTone:true,onMuscle:select,onFrame:f=>el('time').value=f})
 const skin=player.library.skin.bind(player.library)
 player.library.skin=sex=>local(skin(sex))
 await player.load(move.id,'male',move.muscles.map(m=>m.share))
 el('time').max=player.frames-1
 function play(running){
   if(running)player.play()
   else player.pause()
   el('play').textContent=running?'Pause':'Play'
 }
 el('play').onclick=()=>play(!player.playing)
 el('time').oninput=()=>{play(false);player.seek(Number(el('time').value))}
 el('speed').onchange=()=>player.speed=Number(el('speed').value)
 for(const [i,name] of ['All',...move.muscles.map(m=>m.name)].entries()){
   const b=document.createElement('button')
   b.textContent=name
   b.onclick=()=>select(i)
   el('muscles').append(b)
 }
 select(0)
 for(const m of move.mistakes)el('form').add(new Option(m.label,m.id))
 function compare(wrong){
   const choice=move.mistakes.find(m=>m.id===el('form').value)
   player.compare(choice??null,wrong)
   el('compare').hidden=!choice
   el('warning').hidden=!wrong
   el('correct').setAttribute('aria-pressed',String(!wrong))
   el('wrong').setAttribute('aria-pressed',String(wrong))
 }
 el('form').onchange=el('correct').onclick=()=>compare(false)
 el('wrong').onclick=()=>compare(true)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)play(false)})
 window.pauseViewer=()=>play(false)
 window.addEventListener('pagehide',()=>{player.dispose();for(const url of urls.values())URL.revokeObjectURL(url)},{once:true})
 play(!reduced)
 notify('ready')
}
start().catch(fail)
