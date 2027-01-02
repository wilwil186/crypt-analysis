// Botón de donaciones de todas las páginas. Cambia aquí los datos y se actualiza en todas.
{
const LLAVE='@wjh940',NOMBRE='Wilson Jerez',BANCO='Nu',PAYPAL='https://www.paypal.com/paypalme/wilwil186',KOFI='https://ko-fi.com/wilsonjerez';
const boton=document.getElementById('donar');
if(boton&&LLAVE){
 const estilo=document.createElement('style');
 estilo.textContent=`#dlg-donar{border:0;border-radius:18px;padding:24px;width:min(380px,calc(100vw - 32px));box-sizing:border-box;background:#fff;color:#222;font:16px/1.5 system-ui,sans-serif;text-align:center;color-scheme:light}
#dlg-donar::backdrop{background:#000a}
#dlg-donar h2{font-size:22px;line-height:1.2;margin:0 0 8px;color:#222;letter-spacing:0;text-transform:none}
#dlg-donar p{margin:0 0 14px;color:#444;font-size:16px}
#dlg-donar .llave{font-size:28px;font-weight:700;color:#222;background:#f4f4f5;border-radius:12px;padding:12px;margin:0 0 8px;user-select:all;overflow-wrap:anywhere}
#dlg-donar button,#dlg-donar .enlace{display:block;box-sizing:border-box;width:100%;min-height:46px;border:0;border-radius:12px;font:600 16px system-ui,sans-serif;cursor:pointer;margin-top:8px;padding:0 16px}
#dlg-donar .copiar{background:#0062cc;color:#fff}#dlg-donar .cerrar,#dlg-donar .volver{background:none;color:#444}#dlg-donar h2:focus{outline:none}
#dlg-donar .enlace{display:flex;align-items:center;justify-content:center;line-height:1.25;background:#fff;color:#0062cc;box-shadow:inset 0 0 0 2px #0062cc;text-decoration:none;border-radius:12px;font-weight:600;margin-top:8px}
#dlg-donar button:focus-visible,#dlg-donar .enlace:focus-visible{outline:3px solid #0062cc;outline-offset:2px}`;
 const d=document.createElement('dialog');d.id='dlg-donar';d.setAttribute('aria-labelledby','tit-donar');
 d.innerHTML=`<h2 id="tit-donar" tabindex="-1"></h2>
<div class="medios"><button type="button" class="enlace breb">Bre-B (bancos de Colombia)</button><a class="enlace paypal" target="_blank" rel="noopener">PayPal</a><a class="enlace kofi" target="_blank" rel="noopener">Ko-fi</a></div>
<div class="datos"><p>Envía tu donación a esta llave desde la app de tu banco:</p><div class="llave"></div><p class="quien"></p><button type="button" class="copiar">Copiar llave</button><button type="button" class="volver">Volver</button></div>
<button type="button" class="cerrar">Cerrar</button>`;
 const titulo=d.querySelector('h2'),medios=d.querySelector('.medios'),datos=d.querySelector('.datos');
 const ver=llave=>{medios.hidden=llave;datos.hidden=!llave;titulo.textContent=llave?'Dona con Bre-B':'¿Por dónde quieres donar?'};
 ver(false);
 d.querySelector('.breb').onclick=()=>{ver(true);titulo.focus()};
 d.querySelector('.volver').onclick=()=>{ver(false);titulo.focus()};
 d.querySelector('.llave').textContent=LLAVE;
 d.querySelector('.quien').textContent=`${NOMBRE} · ${BANCO}`;
 d.querySelector('.paypal').href=PAYPAL;d.querySelector('.kofi').href=KOFI;
 const copiar=d.querySelector('.copiar');
 copiar.onclick=async()=>{
  let ok=false;
  try{await navigator.clipboard.writeText(LLAVE);ok=true}
  catch{getSelection().selectAllChildren(d.querySelector('.llave'));ok=document.execCommand('copy')}
  copiar.textContent=ok?'Llave copiada':'Mantén pulsada la llave para copiarla';
 };
 d.querySelector('.cerrar').onclick=()=>d.close();
 d.onclick=e=>{if(e.target===d)d.close()};
 d.onclose=()=>{copiar.textContent='Copiar llave';ver(false)};
 document.head.append(estilo);document.body.append(d);
 boton.onclick=()=>d.showModal();boton.hidden=false;
}
}
