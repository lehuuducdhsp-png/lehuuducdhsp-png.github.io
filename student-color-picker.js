/* Bộ chọn màu học sinh. Chỉ lưu khi người dùng xác nhận. */
(()=>{
  'use strict';
  if(!document.getElementById('studentGrid'))return;

  const css=document.createElement('style');
  css.textContent=`
    .advanced-picker{--purple:#8b5cf6;max-width:590px;margin:10px auto 0;padding:0 2px}
    .advanced-picker .picker-tabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-bottom:13px}
    .advanced-picker .picker-tab{background:transparent;border:0;border-bottom:3px solid transparent;padding:10px 4px 9px;color:#64748b;font-size:13px;font-weight:750}
    .advanced-picker .picker-tab.active{border-bottom-color:var(--purple);color:#111827}
    .advanced-picker .picker-gradient-tools{display:grid;gap:9px;margin:0 0 13px;padding:12px;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc}
    .advanced-picker .picker-stops{display:flex;gap:8px;flex-wrap:wrap}
    .advanced-picker .picker-stop{display:flex;align-items:center;gap:7px;border:1px solid #cbd5e1;background:#fff;padding:7px 10px;border-radius:10px;font-size:12px;font-weight:750}
    .advanced-picker .picker-stop.active{border-color:var(--purple);box-shadow:0 0 0 2px #ede9fe}
    .advanced-picker .picker-stop i{display:inline-block;width:20px;height:20px;border-radius:6px;border:1px solid #0002;background:var(--stop)}
    .advanced-picker .picker-angle-row{display:flex;align-items:center;gap:11px;font-size:12px;color:#475569}
    .advanced-picker .picker-angle-row input{flex:1;accent-color:var(--purple)}
    .advanced-picker .picker-angle-row output{min-width:38px;text-align:right;font-weight:800}
    .advanced-picker .picker-sv{position:relative;height:190px;border-radius:13px;cursor:crosshair;touch-action:none;outline:none;box-shadow:inset 0 0 0 1px #0002;overflow:visible}
    .advanced-picker .picker-sv:before{content:'';position:absolute;inset:0;border-radius:13px;background:linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,transparent);pointer-events:none}
    .advanced-picker .picker-point{position:absolute;width:20px;height:20px;border:3px solid white;border-radius:50%;box-shadow:0 0 0 1px #47556955,0 2px 7px #0004;transform:translate(-50%,-50%);pointer-events:none}
    .advanced-picker .picker-hue{width:100%;height:20px;appearance:none;-webkit-appearance:none;border:0;border-radius:99px;margin:13px 0 10px;background:linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00);cursor:pointer}
    .advanced-picker .picker-hue::-webkit-slider-thumb{appearance:none;-webkit-appearance:none;width:22px;height:22px;border:3px solid white;border-radius:50%;background:var(--thumb,#f00);box-shadow:0 0 0 1px #94a3b8,0 2px 5px #0003}
    .advanced-picker .picker-hue::-moz-range-thumb{width:16px;height:16px;border:3px solid white;border-radius:50%;background:var(--thumb,#f00);box-shadow:0 0 0 1px #94a3b8}
    .advanced-picker .picker-input-row{display:grid;grid-template-columns:1fr 45px;gap:9px}
    .advanced-picker .picker-hex-wrap{display:flex;align-items:center;gap:10px;padding:7px 11px;border:1px solid #e2e8f0;border-radius:12px;background:#fff}
    .advanced-picker .picker-live-dot{width:25px;height:25px;flex:none;border-radius:50%;border:1px solid #e2e8f0;background:var(--color)}
    .advanced-picker .picker-hex{width:100%;min-width:0;border:0;outline:none;font-family:ui-monospace,Consolas,monospace;font-weight:800;color:#334155;text-transform:uppercase}
    .advanced-picker .picker-eyedropper{border:1px solid #e2e8f0;border-radius:12px;background:#fff;color:#334155;font-size:19px}
    .advanced-picker .picker-eyedropper svg{width:20px;height:20px;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;fill:none;vertical-align:middle}
    .advanced-picker .picker-eyedropper:disabled{opacity:.4;cursor:not-allowed}
    .advanced-picker .picker-palette-label{font-size:11px;color:#64748b;font-weight:750;margin:14px 0 6px}
    .advanced-picker .picker-presets{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:6px}
    .advanced-picker .picker-preset{min-height:27px;aspect-ratio:1;border:2px solid transparent;border-radius:8px;background:var(--preset)}
    .advanced-picker .picker-preset:disabled{opacity:.22;cursor:not-allowed}
    .advanced-picker .picker-preset.selected{outline:2px solid #111827;outline-offset:1px}
    .advanced-picker .picker-hint{margin:10px 0;color:#64748b;font-size:11px}
    .advanced-picker .picker-hint.warning{color:#b91c1c;font-weight:800}
    .advanced-picker-preview{padding:13px 15px;margin:12px 0 17px;border-radius:12px;border-left:6px solid var(--accent);background:var(--bg);color:var(--fg)}
    .advanced-picker-preview b,.advanced-picker-preview small{display:block}
    @media(max-width:560px){.advanced-picker .picker-sv{height:170px}.advanced-picker .picker-presets{grid-template-columns:repeat(8,minmax(0,1fr))}}
  `;
  document.head.appendChild(css);

  const normalize=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)?value.toUpperCase():'';
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const hexToHsv=hex=>{
    const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
    let h=0;if(d){switch(max){case r:h=((g-b)/d)%6;break;case g:h=(b-r)/d+2;break;default:h=(r-g)/d+4}h=(h*60+360)%360}
    return{h,s:max?d/max:0,v:max};
  };
  const hsvToHex=({h,s,v})=>{
    const c=v*s,x=c*(1-Math.abs((h/60)%2-1)),m=v-c;
    const [r,g,b]=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
    return '#'+[r,g,b].map(n=>Math.round((n+m)*255).toString(16).padStart(2,'0')).join('').toUpperCase();
  };
  const otherColorOwner=(hex,id)=>db.students.find(s=>s.id!==id&&normalize(s.color)===hex);
  const stateOf=s=>({mode:s.colorMode==='gradient'?'gradient':'solid',primary:normalize(s.color)||'#0F766E',secondary:normalize(s.color2)||'#38BDF8',angle:clamp(Number.isFinite(Number(s.colorAngle))?Number(s.colorAngle):135,0,360),stop:'primary'});
  const displayStyle=s=>{
    const primary=normalize(s.primary)||'#0F766E',secondary=normalize(s.secondary)||primary;
    const mix=(hex,white)=>mixStudentHex(hex,'#FFFFFF',white);
    return{bg:s.mode==='gradient'?`linear-gradient(${s.angle}deg,${mix(primary,.85)},${mix(secondary,.85)})`:mix(primary,.85),fg:mixStudentHex(primary,'#0F172A',.28),accent:s.mode==='gradient'?`linear-gradient(${s.angle}deg,${primary},${secondary})`:primary,line:primary};
  };
  const previewHtml=(name,s)=>{const c=displayStyle(s);return `<div class="advanced-picker-preview" style="--accent:${c.line};--bg:${c.bg};--fg:${c.fg}"><b>${esc(name||'Học sinh')}</b><small>${s.mode==='gradient'?'Gradient '+s.angle+'°':'Màu đồng nhất'} • Khoa học tự nhiên • 17:30–19:00</small></div>`};

  function mountAdvancedPicker(host,record,studentId,onChange){
    let state=stateOf(record),dragging=false;
    host.innerHTML=`<div class="advanced-picker"><div class="picker-tabs" role="tablist" aria-label="Kiểu màu"><button type="button" class="picker-tab" data-mode="solid" role="tab">Màu đồng nhất</button><button type="button" class="picker-tab" data-mode="gradient" role="tab">Màu gradient</button></div><div class="picker-gradient-tools" hidden><div class="picker-stops"><button type="button" class="picker-stop" data-stop="primary"><i></i>Điểm màu 1</button><button type="button" class="picker-stop" data-stop="secondary"><i></i>Điểm màu 2</button></div><label class="picker-angle-row">Góc chuyển màu <input class="picker-angle" type="range" min="0" max="360" step="1"><output class="picker-angle-value"></output></label></div><div class="picker-sv" role="slider" tabindex="0" aria-label="Độ sáng và độ đậm màu" aria-valuemin="0" aria-valuemax="100"><span class="picker-point"></span></div><input class="picker-hue" type="range" min="0" max="360" step="1" aria-label="Sắc màu cầu vồng"><div class="picker-input-row"><label class="picker-hex-wrap"><i class="picker-live-dot"></i><input class="picker-hex" aria-label="Mã màu HEX" maxlength="7" spellcheck="false"></label><button type="button" class="picker-eyedropper" title="Lấy màu từ màn hình" aria-label="Lấy màu từ màn hình"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5.5 4 4M4 20l4.5-1 10-10a2.8 2.8 0 0 0-4-4l-10 10L4 20Z"/><path d="m13.5 6.5 4 4"/></svg></button></div><div class="picker-palette-label">32 màu gợi ý (hoặc tự phối bất kỳ màu nào ở phía trên)</div><div class="picker-presets"></div><div class="picker-hint"></div></div>`;
    const root=host.querySelector('.advanced-picker'),square=root.querySelector('.picker-sv'),point=root.querySelector('.picker-point'),hue=root.querySelector('.picker-hue'),hexInput=root.querySelector('.picker-hex'),presets=root.querySelector('.picker-presets'),hint=root.querySelector('.picker-hint');
    const selected=()=>state.stop==='secondary'?state.secondary:state.primary;
    const setSelected=hex=>{const clean=normalize(hex);if(!clean)return;if(state.stop==='secondary')state.secondary=clean;else state.primary=clean;paint()};
    const paint=()=>{
      const hsv=hexToHsv(selected()),pure=hsvToHex({h:hsv.h,s:1,v:1}),taken=otherColorOwner(state.primary,studentId);
      root.querySelectorAll('[data-mode]').forEach(b=>{const active=b.dataset.mode===state.mode;b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active))});
      root.querySelector('.picker-gradient-tools').hidden=state.mode!=='gradient';
      root.querySelectorAll('[data-stop]').forEach(b=>{const stop=b.dataset.stop;b.classList.toggle('active',state.stop===stop);b.querySelector('i').style.setProperty('--stop',state[stop])});
      root.querySelector('.picker-angle').value=String(state.angle);root.querySelector('.picker-angle-value').textContent=state.angle+'°';
      square.style.backgroundColor=pure;point.style.left=hsv.s*100+'%';point.style.top=(1-hsv.v)*100+'%';square.setAttribute('aria-valuenow',String(Math.round(hsv.v*100)));
      hue.value=String(Math.round(hsv.h));hue.style.setProperty('--thumb',pure);hexInput.value=selected();root.querySelector('.picker-live-dot').style.setProperty('--color',selected());
      presets.innerHTML=studentColorPalette.map((color,i)=>{const used=state.stop==='primary'&&otherColorOwner(color,studentId);return `<button type="button" class="picker-preset ${selected()===color?'selected':''}" style="--preset:${color}" data-preset="${color}" title="Màu gợi ý ${i+1}${used?' (đã có học sinh khác dùng)':''}" ${used?'disabled':''}></button>`}).join('');
      hint.textContent=taken?`Màu chính ${state.primary} đã dùng cho ${taken.name}. Hãy chọn màu khác.`:'Mỗi học sinh có một màu chính riêng; chỉnh sửa sẽ chỉ lưu khi nhấn Lưu.';
      hint.classList.toggle('warning',!!taken);
      onChange({...state},!!taken);
    };
    const updateSquare=event=>{const rect=square.getBoundingClientRect();if(!rect.width||!rect.height)return;const hsv=hexToHsv(selected());hsv.s=clamp((event.clientX-rect.left)/rect.width,0,1);hsv.v=1-clamp((event.clientY-rect.top)/rect.height,0,1);setSelected(hsvToHex(hsv))};
    square.addEventListener('pointerdown',event=>{dragging=true;square.setPointerCapture?.(event.pointerId);updateSquare(event)});
    square.addEventListener('pointermove',event=>{if(dragging)updateSquare(event)});
    square.addEventListener('pointerup',()=>dragging=false);square.addEventListener('pointercancel',()=>dragging=false);
    square.addEventListener('keydown',event=>{const hsv=hexToHsv(selected());if(event.key==='ArrowLeft')hsv.s-=.02;else if(event.key==='ArrowRight')hsv.s+=.02;else if(event.key==='ArrowUp')hsv.v+=.02;else if(event.key==='ArrowDown')hsv.v-=.02;else return;event.preventDefault();hsv.s=clamp(hsv.s,0,1);hsv.v=clamp(hsv.v,0,1);setSelected(hsvToHex(hsv))});
    hue.addEventListener('input',()=>{const hsv=hexToHsv(selected());hsv.h=Number(hue.value);setSelected(hsvToHex(hsv))});
    hexInput.addEventListener('change',()=>{const value=normalize(hexInput.value);if(value)setSelected(value);else{hexInput.value=selected();hint.textContent='Mã HEX phải có dạng #RRGGBB.';hint.classList.add('warning')}});
    root.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{state.mode=button.dataset.mode;if(state.mode==='solid')state.stop='primary';paint()}));
    root.querySelectorAll('[data-stop]').forEach(button=>button.addEventListener('click',()=>{state.stop=button.dataset.stop;paint()}));
    root.querySelector('.picker-angle').addEventListener('input',event=>{state.angle=Number(event.target.value);paint()});
    presets.addEventListener('click',event=>{const button=event.target.closest('[data-preset]');if(button&&!button.disabled)setSelected(button.dataset.preset)});
    const eyedropper=root.querySelector('.picker-eyedropper');eyedropper.disabled=typeof window.EyeDropper!=='function';if(eyedropper.disabled)eyedropper.title='Trình duyệt chưa hỗ trợ lấy màu từ màn hình';
    eyedropper.addEventListener('click',async()=>{try{const result=await new window.EyeDropper().open();setSelected(result.sRGBHex)}catch{}});
    paint();
    return{get:()=>({...state}),setPrimary:hex=>{state.stop='primary';setSelected(hex)}};
  }

  let boardPicker=null;
  window.renderStudentColorBoard=function(id){
    const root=document.getElementById('studentColorBoard'),s=db.students.find(x=>x.id===id);if(!root||!s)return;
    root.dataset.studentId=id;
    root.innerHTML=`<p class="sub">Chọn học sinh rồi phối màu theo ý thích. Màu chính của mỗi em không được trùng nhau.</p><div class="color-board-list">${db.students.map(item=>`<button type="button" class="color-board-student ${item.id===id?'active':''}" onclick="renderStudentColorBoard('${item.id}')"><i class="student-color-dot" style="background:${studentColor(item.id).accent}"></i><span>${esc(item.name)}${item.status==='inactive'?' • Đã nghỉ':''}</span></button>`).join('')}</div><h3 style="margin:0 0 7px">Chọn màu cho ${esc(s.name)}</h3><div id="advancedBoardPicker"></div><input type="hidden" id="studentBoardChosen" value="${normalize(s.color)||'#0F766E'}"><div id="advancedBoardPreview"></div><div class="actions"><button type="button" class="btn primary" id="studentBoardSave">✓ Lưu màu học sinh</button><button type="button" class="btn outline" onclick="closeModal()">Hủy</button></div>`;
    const saveButton=root.querySelector('#studentBoardSave');
    boardPicker=mountAdvancedPicker(root.querySelector('#advancedBoardPicker'),s,id,(state,duplicate)=>{
      root.querySelector('#studentBoardChosen').value=state.primary;
      root.querySelector('#advancedBoardPreview').innerHTML=previewHtml(s.name,state);
      saveButton.disabled=duplicate;
    });
    saveButton.addEventListener('click',()=>window.saveStudentBoardColor());
  };

  window.chooseStudentBoardColor=hex=>boardPicker?.setPrimary(hex);
  window.saveStudentBoardColor=function(){
    const root=document.getElementById('studentColorBoard'),s=db.students.find(x=>x.id===root?.dataset.studentId);if(!s||!boardPicker)return;
    const value=boardPicker.get(),owner=otherColorOwner(value.primary,s.id);if(owner){toast(`Màu chính đã được dùng cho ${owner.name}.`);return}
    if(s.color===value.primary&&(s.colorMode||'solid')===value.mode&&(s.color2||'#38BDF8')===value.secondary&&(Number.isFinite(Number(s.colorAngle))?Number(s.colorAngle):135)===value.angle){closeModal();return}
    pushUndo(`đổi màu của ${s.name}`);
    Object.assign(s,{color:value.primary,colorMode:value.mode,color2:value.secondary,colorAngle:value.angle});
    closeModal();save();toast(`Đã lưu màu riêng cho ${s.name}.`);
  };

  const originalOpenStudentModal=window.openStudentModal;
  window.openStudentModal=function(id=''){
    originalOpenStudentModal(id);
    const form=document.querySelector('#modalBody form[data-student-id]'),hidden=form?.elements?.color,field=hidden?.closest('.field.full');if(!field)return;
    const s=db.students.find(item=>item.id===id)||{},hex=normalize(s.color)||normalize(hidden.value)||'#0F766E';
    field.innerHTML=`<label>🎨 Màu nhận diện trên thời khóa biểu</label><input type="hidden" name="color" value="${hex}"><input type="hidden" name="colorMode"><input type="hidden" name="color2"><input type="hidden" name="colorAngle"><div id="advancedFormPicker"></div><div id="advancedFormPreview"></div>`;
    const record={...s,color:hex},preview=field.querySelector('#advancedFormPreview');
    mountAdvancedPicker(field.querySelector('#advancedFormPicker'),record,id,(state,duplicate)=>{
      form.elements.color.value=state.primary;
      form.elements.colorMode.value=state.mode;
      form.elements.color2.value=state.secondary;
      form.elements.colorAngle.value=String(state.angle);
      preview.innerHTML=previewHtml(form.elements.name.value||'Học sinh',state);
      preview.dataset.duplicate=String(duplicate);
    });
  };
})();
