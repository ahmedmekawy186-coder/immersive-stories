/* v8 extras: tracks the playing voice element (mouth sync) and a synthesized classroom murmur */
(function(){
  const op=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(){try{const m=/(?:\d+-)?([A-Za-z0-9_]+)\.mp3/.exec(this.src||'');this.__id=m?m[2]:null;if(this.__id&&this.__id!=='zz_voice')window.__voiceEl=this;}catch(e){}return op.apply(this,arguments);};
  let ctx=null,cur=null;
  function C(){if(!ctx){const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;ctx=new A();}if(ctx.state==='suspended')ctx.resume();return ctx;}
  function murmur(dur){
    const c=C();if(!c)return;dur=dur||5;const t0=c.currentTime,out=c.createGain();out.gain.value=0;out.connect(c.destination);
    out.gain.linearRampToValueAtTime(.11,t0+.5);out.gain.setValueAtTime(.11,t0+dur-1.4);out.gain.linearRampToValueAtTime(0,t0+dur);
    const nb=c.createBuffer(1,c.sampleRate*2,c.sampleRate),d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    const stops=[];
    for(let v=0;v<5;v++){ // five overlapping "voices": breathy noise through vowel formants, syllable-rate amplitude
      const n=c.createBufferSource();n.buffer=nb;n.loop=true;
      const f1=c.createBiquadFilter();f1.type='bandpass';f1.frequency.value=380+Math.random()*350;f1.Q.value=4;
      const f2=c.createBiquadFilter();f2.type='bandpass';f2.frequency.value=1100+Math.random()*900;f2.Q.value=5;
      const o=c.createOscillator();o.type='sawtooth';o.frequency.value=95+Math.random()*130;const og=c.createGain();og.gain.value=.5;
      const am=c.createGain();am.gain.value=0;const pan=c.createStereoPanner?c.createStereoPanner():null;if(pan)pan.pan.value=Math.random()*1.6-.8;
      n.connect(f1);o.connect(og);og.connect(f1);f1.connect(f2);f2.connect(am);if(pan){am.connect(pan);pan.connect(out);}else am.connect(out);
      n.start(t0);o.start(t0);
      // random syllables
      let t=t0+Math.random()*.4;while(t<t0+dur){const l=.12+Math.random()*.22;am.gain.setValueAtTime(0,t);am.gain.linearRampToValueAtTime(.16+Math.random()*.12,t+l*.4);am.gain.linearRampToValueAtTime(0,t+l);f1.frequency.setValueAtTime(380+Math.random()*350,t);t+=l+(Math.random()<.25?.3+Math.random()*.5:Math.random()*.1);}
      n.stop(t0+dur+.1);o.stop(t0+dur+.1);
    }
    window.__murmurLog=(window.__murmurLog||[]);window.__murmurLog.push(performance.now()/1000);
  }
  window.V8={murmur};
  window.addEventListener('v5-mood',e=>{try{if(e.detail.who==='students'&&e.detail.mood==='chat')murmur(5);}catch(x){}});
})();
