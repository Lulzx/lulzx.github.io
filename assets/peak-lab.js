  // A local port of peak_formula_s29. The visualization code is outside the byte budget.
  const weights = Int8Array.from(atob('HST29e3x5fQn9/v1+PT7HATvB+gFCuwG+P32FPnb/Ors2gjXKvsMAB3uKQkIAvsnHRgeFBEQEQLR5wr6LRI5Ixz99f/x+Pog/+zv7fQPMgMQ9vDyDvH6/fMH06Q/8AH8IOHR8wDY5twNRDAODxAggdrqAhP7ugqk4tTm0fc56hIEBgcDEQYVAwURCgj++vkFAu7wFPT87/38/gXy8QH1/P8B8vT4/wL78Q4BC/snHQT9NRHh9L8EBQr6LRI5AAH+CQUIBQ4GCQ0G/wse/f8FC/0E2vEI/Pr++vrw//fy6vEVBQEC+hQlFgICBtb9+P/85eAUCvjs6vX/+B8W/xIF/f79+QoPAvX1//wEEAr1+//7CvT2BvoA/+sI+gACDPzWFfwC/fXu8AkA9PMCEQD4BQkN//rmDf32CQwZ'), c => c.charCodeAt(0));
  const sum = xs => xs.reduce((a,b) => a + b, 0);
  const mean = xs => sum(xs) / xs.length;
  const max = xs => Math.max(...xs);
  const std = xs => {
    const m = mean(xs);
    return Math.sqrt(mean(xs.map(v => (v-m)**2)));
  };
  const seq = (n, f) => Array.from({length:n}, (_,i) => f(i));
  const fmt = x => x.toFixed(2);
  const signed = x => (x < 0 ? '−' : '+') + fmt(Math.abs(x));

  function forecast(x) {
    const week = max(x.slice(-168,-144));
    const scale = mean(x.slice(168).map((v,i) => Math.abs(v-x[i])));
    const matches = x.slice(-72).filter((v,i) => v > 0 && v === x[x.length-240+i]).length;
    if (!scale || matches > 36) return {value:week, scale, matches, copy:true};
    if (!x.slice(0,336).some(Boolean)) return {value:x.at(-1), scale, matches, cold:true};
    const p = seq(21, i => x.slice(i*24, i*24+24).map(v => v/scale));
    const b = mean(p.map(max));
    const d = p.map(row => max(row)-b);
    const center = mean(p.flat());
    const m = p.map(row => mean(row)-center);
    const u = d.slice(-7), v = [d[0],d[7],d[14]];
    const a = max(v), g = max(d.slice(-3)), t = Math.tanh(g), l = mean([m[0],m[7],m[14]]);
    const h = m[14]+g+a+2.4873261+l-t;
    const y = Math.max(Math.min(a+t,max(u)),Math.tanh(max(d))+Math.min(d[20],h));
    const r = seq(3, j => p[20][21+j]-mean(p.map(row => row[21+j])));
    const f = [y,...d,...m,...r,std(d),std(u),std(v),a,max(u),g,max(d),Math.min(...v),Math.min(...u),t,
      Math.tanh(mean(v)),Math.tanh(mean(u)),Math.abs(d[20]-a),Math.abs(m[20]-m[14]),Math.abs(m[20]-l),std(m),1];
    const groups = [f,f.map(Math.tanh),f.map(Math.abs),f.map(n=>Math.abs(n-y)),f.map(n=>Math.abs(n-a))];
    const parts = groups.map((group,i)=>sum(group.map((n,j)=>n*weights[i*63+j]))*0.00278511*scale);
    return {value:Math.max(0,b*scale+sum(parts)),scale,matches,parts};
  }

  const css = `
    :host {display:block;margin:1.45em 0;color:var(--ink);font: 450 16px/1.35 var(--sans);font-variant-numeric:tabular-nums;container-type:inline-size}
    * {box-sizing:border-box}
    section {border-block:1px solid var(--rule);padding:18px 0}
    header,label,.pair {display:flex;align-items:center;justify-content:space-between;gap:8px}
    header {font-size:19px;font-weight:620;margin-bottom:16px}
    button,input {font:inherit;color:inherit;accent-color:var(--oxide);cursor:pointer}
    button {background:none;border:1px solid var(--rule);min-height:34px;padding:4px 10px;border-radius:4px}
    button:hover {border-color:var(--oxide)}
    button[aria-pressed=true] {background:var(--oxide);color:var(--sheet);border-color:var(--oxide)}
    button:focus-visible,input:focus-visible,summary:focus-visible {outline:2px solid var(--oxide);outline-offset:3px}
    header button {font-size:14px;font-weight:500}
    input[type=range] {display:block;width:100%;margin:0;height:32px}
    output,strong {font-weight:620;color:var(--oxide)}
    p {margin:10px 0 0}
    .sub {color:var(--ink-2);font-size:15px}
    .mark {background:var(--sheet-2);border-radius:3px;padding:12px 14px;margin-top:12px}
    .big {font-size:26px;line-height:1.15;letter-spacing:-.02em}
    .slots {display:grid;grid-template-columns:3.4em repeat(5,1fr) 2.8em;align-items:center;gap:4px;text-align:center}
    .slots>*:nth-child(7n+1){text-align:left}
    .slots button,.slot {padding:0;line-height:38px;min-height:38px}
    .slot {background:var(--sheet-2);border-radius:3px}
    .lit {background:var(--oxide);color:var(--sheet)}
    .median {border-top:1px solid var(--rule);margin-top:8px;padding-top:8px}
    .options {display:flex;gap:5px;flex-wrap:wrap}
    .options button {flex:1;min-height:38px;font-weight:550}
    .bars {display:grid;grid-template-columns:repeat(21,1fr);height:148px;align-items:end;gap:2px;position:relative;margin:9px 0 4px}
    .bars button {padding:0;border:0;min-height:0;height:100%;display:flex;align-items:end}
    .bars i {width:100%;display:block;background:var(--ink-2);opacity:.53}
    .bars button:nth-child(7n+1) i {background:var(--oxide);opacity:1}
    .bars button[aria-pressed=true] {background:transparent}
    .bars button[aria-pressed=true] i {background:var(--turmeric);outline:1px solid var(--ink);opacity:1}
    .bars button:hover i {opacity:1}
    .weeks {display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center}
    .weeks span {border-top:1px solid var(--rule);padding-top:4px}
    .profile {display:flex;align-items:end;height:72px;gap:2px;margin-top:9px}
    .profile i {flex:1;background:var(--ink-2)}
    .profile .peak {background:var(--oxide)}
    .switch {justify-content:start;margin:4px 0 14px;cursor:pointer}
    .switch input {width:18px;height:18px;margin:0}
    .track {height:10px;background:var(--sheet-2);position:relative}
    .track i {display:block;height:100%;background:var(--ink-2)}
    .track i.accent {background:var(--oxide)}
    .track i.neg {background:var(--ink-2)}
    .costs {margin:14px 0}
    .costs label {margin-bottom:7px}
    .row {margin-top:10px}
    .row .pair {margin-bottom:3px}
    .zero:before {content:"";position:absolute;left:50%;top:-2px;bottom:-2px;border-left:1px solid var(--ink)}
    summary {cursor:pointer;color:var(--oxide);font-weight:550;margin-top:14px;text-decoration:underline;text-underline-offset:3px}
    .total {display:flex;justify-content:space-between;gap:6px;align-items:center;flex-wrap:wrap}
    .total span {display:block;font-size:14px}
    .total b {font-size:21px;font-weight:550}
    svg {display:block;width:100%;overflow:visible}
    @container (max-width:380px){section{font-size:15px}.mark{padding:10px}.total b{font-size:18px}.slots{gap:3px;grid-template-columns:3em repeat(5,1fr) 2.3em}.total span{font-size:13px}header{font-size:18px}}
  `;
  const panel = (name,body) => `<style>${css}</style><section><header>${name}<button id="reset">Reset</button></header>${body}</section>`;
  const radio = (list,active) => list.map(n => `<button data-value="${n}" aria-pressed="${n===active}">${n}∶1</button>`).join('');
  const ratios = [1,4,9,19];
  let ratio=9;
  const bus = new EventTarget();
  const bar = (label,value,width,accent=false,left=0,zero=false) =>
    `<div class="row"><div class="pair"><span>${label}</span><b>${value}</b></div><div class="track ${zero?'zero':''}"><i class="${accent?'accent':'neg'}" style="width:${width}%;margin-left:${left}%"></i></div></div>`;

  function timing(root) {
    const labels=['Mon','Tue','Wed'];
    let hours=[1,2,3];
    root.innerHTML=panel('Move the 100 kW load',`<div class="slots"><span></span>${seq(5,i=>`<span>${i+1} pm</span>`).join('')}<span>Peak</span>
      ${labels.map((day,d)=>`<span>${day}</span>${seq(5,h=>`<button data-day="${d}" data-hour="${h}" aria-label="${day} at ${h+1} pm"></button>`).join('')}<b>100</b>`).join('')}</div>
      <div class="slots median"><span>Median</span>${seq(5,()=>'<span class="slot"></span>').join('')}<strong></strong></div>
      <div class="mark" aria-live="polite"></div>`);
    function draw(){
      root.querySelectorAll('[data-day]').forEach(b=>{
        const on=hours[b.dataset.day]===Number(b.dataset.hour);
        b.setAttribute('aria-pressed',on);
        b.textContent=on?'100':'0';
      });
      const med=seq(5,h=>hours.filter(v=>v===h).length>=2?100:0);
      root.querySelectorAll('.slot').forEach((el,h)=>{
        el.textContent=med[h];
        el.classList.toggle('lit',!!med[h]);
      });
      root.querySelector('.median strong').textContent=max(med);
      root.querySelector('.mark').innerHTML=`<div class="pair">Peak of hourly medians <strong>${max(med)} kW</strong></div><div class="pair">Median of daily peaks <strong>100 kW</strong></div><p class="sub">${max(med)?'At least two days line up. The peak survives.':'Each hour has two or more zeros. The peak disappears.'}</p>`;
    }
    root.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{hours[b.dataset.day]=Number(b.dataset.hour);draw()});
    root.querySelector('#reset').onclick=()=>{hours=[1,2,3];draw()};
    draw();
  }
  function costOrScores(root,score) {
    const choice=`<div class="costs"><label>Cost of shortfall vs. excess</label><div class="options" role="group" aria-label="Shortfall cost ratio">${radio(ratios,ratio)}</div></div>`;
    root.innerHTML=panel(score?'Rescore the forecasts':'Plan for a 100 kW peak',choice+(score?'':`
      <label for="plan">Capacity reserved <output id="kw"></output></label>
      <input id="plan" type="range" min="90" max="110" value="99">
      <div id="graph"></div>`)+`<div id="result" aria-live="polite"></div>`);
    const out=root.querySelector('#result'), slider=root.querySelector('#plan');
    function draw(){
      root.querySelectorAll('[data-value]').forEach(el=>el.setAttribute('aria-pressed',Number(el.dataset.value)===ratio));
      const q=ratio/(1+ratio);
      if(score){
        // Meter-averaged pinball losses from val_peaks.csv. Forecasts remain fixed.
        const rows=[
          ['Same weekday last week',.569187,.563416,.561492,.560531],
          ['Seven-day maximum',1.006510,.460163,.278047,.186989],
          ['Formula and rules',.786560,.369261,.230161,.160611],
          ['Chronos, daily q90',.917502,.398499,.225499,.138999],
          ['1,023-byte model',.761222,.351091,.214381,.146026],
          ['Chronos, hourly q90 max',.733754,.341507,.210758,.145383]
        ];
        const col=ratios.indexOf(ratio)+1, vals=rows.map(r=>r[col]);
        const best=vals.indexOf(Math.min(...vals));
        const change=100*(vals[4]/Math.min(vals[3],vals[5])-1);
        out.innerHTML=rows.map(([label],i)=>bar(label,vals[i].toFixed(4),100*vals[i]/max(vals),i===4)).join('')+
          `<div class="mark">Lowest loss at ${ratio}∶1 <strong>${rows[best][0]}</strong>.<p>The small model’s loss is ${fmt(Math.abs(change))}% ${change>0?'above':'below'} the better of the two Chronos forecasts.</p></div>`;
      }else{
        const plan=Number(slider.value), err=100-plan, loss=Math.max(q*err,(q-1)*err);
        root.querySelector('#kw').textContent=plan+' kW';
        const y=val=>130-12*val;
        root.querySelector('#graph').innerHTML=`<svg viewBox="0 0 330 158" aria-hidden="true">
          <path d="M15 130H315M165 12V130" stroke="var(--rule)" stroke-dasharray="3 3"/>
          <path d="M15 130V${y(10*q)}L165 130L315 ${y(10*(1-q))}V130Z" fill="var(--oxide)" opacity=".08"/>
          <path d="M15 ${y(10*q)}L165 130L315 ${y(10*(1-q))}" stroke="var(--oxide)" stroke-width="2.5" fill="none"/>
          <path d="M${165-err*15} 130V${y(loss)}" stroke="var(--ink)" stroke-dasharray="2 2"/>
          <circle cx="${165-err*15}" cy="${y(loss)}" r="5" stroke="var(--ink)" fill="var(--turmeric)"/>
          <g fill="var(--ink-2)" font-size="13"><text x="59" y="15">Short</text><text x="235" y="15">Spare</text>
          <text x="15" y="149">90</text><text x="165" y="149" text-anchor="middle">100 kW</text><text x="315" y="149" text-anchor="end">110</text></g></svg>`;
        out.innerHTML=`<div class="mark"><div class="pair">${err?Math.abs(err)+' kW '+(err>0?'short':'spare'):'Exact forecast'}<strong>Loss ${fmt(loss)}</strong></div><p class="sub">At ${ratio}∶1, the target percentile is ${Math.round(q*100)}%. One kW short costs as much as ${ratio} kW spare.</p></div>`;
      }
    }
    const select=n=>{ratio=n;bus.dispatchEvent(new Event('change'))};
    bus.addEventListener('change',draw);
    root.querySelectorAll('[data-value]').forEach(el=>el.onclick=()=>select(Number(el.dataset.value)));
    if(slider)slider.oninput=draw;
    root.querySelector('#reset').onclick=()=>{if(slider)slider.value=99;select(9)};
    draw();
    return ()=>bus.removeEventListener('change',draw);
  }

  function meter(root){
    root.innerHTML=panel('Run the synthetic meter',`
      <label for="rise">Daily growth <output id="rate"></output></label>
      <input type="range" id="rise" min="0" max="0.6" step="0.05" value="0.2">
      <label for="load">Weekday load <output id="amount"></output></label>
      <input type="range" id="load" min="0" max="50" step="1" value="25">
      <label class="switch"><input type="checkbox" id="copy">Repeat the final 72 hours from last week</label>
      <div class="pair">21 daily peaks <span class="sub">Mondays in red</span></div>
      <div class="bars">${seq(21,i=>`<button data-day="${i}"><i></i></button>`).join('')}</div>
      <div class="weeks sub"><span>Week 1</span><span>Week 2</span><span>Week 3</span></div>
      <div class="mark"><div id="selected" class="pair"></div><div class="profile">${'<i></i>'.repeat(24)}</div>
      <div class="pair sub"><span>Midnight</span><span>Noon</span><span>11 pm</span></div></div>
      <div id="calculation" aria-live="polite"></div>
      <details><summary>See the five groups of 63 terms</summary><div id="groups"></div></details>`);
    const $=id=>root.querySelector('#'+id);
    const buttons=root.querySelectorAll('[data-day]');
    let selected=14;
    function draw(){
      const rate=Number($('rise').value), load=Number($('load').value);
      $('rate').textContent=fmt(rate)+' kW/day';
      $('amount').textContent=load+' kW';
      const x=seq(504,i=>{
        const d=Math.floor(i/24),h=i%24;
        return 12+(d%7<5 && h>=8 && h<18?load:0)+d*rate+Math.sin(h*Math.PI/12);
      });
      if($('copy').checked) for(let i=432;i<504;i++)x[i]=x[i-168];
      const days=seq(21,i=>x.slice(i*24,i*24+24)),peaks=days.map(max);
      const name=i=>['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i%7]+' · Week '+(1+Math.floor(i/7));
      buttons.forEach((btn,i)=>{
        btn.firstChild.style.height=(100*peaks[i]/80)+'%';
        btn.setAttribute('aria-pressed',selected===i);
        btn.title=`${name(i)}, peak ${fmt(peaks[i])} kW`;
        btn.setAttribute('aria-label',btn.title);
      });
      $('selected').innerHTML=`<b>${name(selected)}</b><strong>${fmt(peaks[selected])} kW peak</strong>`;
      root.querySelectorAll('.profile i').forEach((tick,i)=>{
        const v=days[selected][i];
        tick.style.height=(100*v/80)+'%';
        tick.classList.toggle('peak',v===peaks[selected]);
        tick.title=`${i}:00 · ${fmt(v)} kW`;
      });
      const result=forecast(x), avg=mean(peaks);
      const equation=result.copy?`<p>${result.matches} of 72 readings match. The program copies last Monday’s peak and skips the regression.</p>`:
        `<div class="total"><div><span>Mean peak</span><b>${fmt(avg)}</b></div><div><span>Correction</span><b>${signed(sum(result.parts))}</b></div><div><span>Monday</span><strong class="big">${fmt(result.value)} kW</strong></div></div>`;
      $('calculation').innerHTML=`<p class="pair sub">Typical weekly change <b>${fmt(result.scale)} kW</b></p>`+ (result.copy?
        `<div class="mark"><strong class="big">${fmt(result.value)} kW</strong>${equation}</div>`:`<div class="mark">${equation}</div>`);
      root.querySelector('details').hidden=result.copy;
      if(result.parts){
        const labels=['Original values','Squashed values','Absolute values','Distance from formula','Distance from weekday high'];
        const limit=max(result.parts.map(Math.abs))||1;
        $('groups').innerHTML=result.parts.map((v,i)=>{
          const len=50*Math.abs(v)/limit;
          return bar(labels[i],signed(v)+' kW',len,v>=0,v>=0?50:50-len,true);
        }).join('')+`<p class="sub">Each bar sums 63 weighted terms. Left subtracts from the average peak. Right adds to it. Together they give ${signed(sum(result.parts))} kW before rounding.</p>`;
      }
    }
    buttons.forEach((btn,i)=>btn.onclick=()=>{selected=i;draw()});
    for(const id of ['rise','load','copy'])$(id).oninput=draw;
    $('reset').onclick=()=>{$('rise').value=.2;$('load').value=25;$('copy').checked=false;selected=14;draw()};
    draw();
  }

  class PeakLab extends HTMLElement {
    connectedCallback(){
      const root=this.shadowRoot||this.attachShadow({mode:'open'});
      switch(this.dataset.show){
        case 'timing':timing(root);break;
        case 'meter':meter(root);break;
        default:this.clean=costOrScores(root,this.dataset.show==='scores');
      }
    }
    disconnectedCallback(){this.clean?.()}
  }
  customElements.define('peak-lab', PeakLab);
