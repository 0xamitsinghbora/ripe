const exRow = (n, v, k='train') => `<div class="row">${tile(k,'dumb',40)}<div class="grow"><div class="rt">${n}</div><div class="meta">${v}</div></div>${s('chev','#75767E',16)}</div>`;
const weekCells = (st) => `<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px">${'MTWTFSS'.split('').map((d,i)=>{const x=st[i];return `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><span class="meta" style="font-size:12px">${d}</span><div style="width:36px;height:36px;border-radius:18px;display:flex;align-items:center;justify-content:center;${x==='done'?'background:#17171B':x==='today'?'box-shadow:0 0 0 2px #17171B;background:#fff':x==='plan'?'background:'+F.train.tint:'background:#EEEEEA'}">${x==='done'?s('check','#fff',16,2.8):x==='today'?s('dumb','#17171B',16,2.2):x==='plan'?s('dumb',F.train.ink,16,2):''}</div><span style="font-size:11px;font-weight:600;color:#5F6068">${x==='done'?'Done':x==='today'?'Today':x==='plan'?'Plan':'Rest'}</span></div>`}).join('')}</div>`;

S('Train, before a plan', 'Two clear ways in: let Ripe build a plan, or just log what you did. No empty dashboard.', `
  <div class="scroll">
    <h1>Train</h1>
    <div class="card pad" style="display:flex;flex-direction:column;gap:14px">${tile('train','dumb',52)}<h2 style="font-size:22px;line-height:28px">A workout plan that fits your week and your joints</h2><p class="lead">3 days, 45 minutes, built around your knees and lower back.</p><div class="btn">Build my plan</div></div>
    <div class="card">${row('Log a workout you did','Type, say or pick exercises','',tile('grey','edit',40))}${row('Try a 20-minute starter','Full body, no equipment','',tile('grey','play',40))}</div>
  </div>${capture('e.g. bench 3 × 8 at 50 kg')}${nav('Train')}`);

S('Plan setup', 'Days as tappable letters and time as segments. Already set from onboarding.', `
  ${hdrX('Your workout plan')}
  <div class="scroll in" style="gap:12px">
    <div class="meta" style="font-weight:700">Goal</div><div class="seg"><span class="on">Lose fat</span><span>Build muscle</span><span>Get fitter</span></div>
    <div class="meta" style="font-weight:700;margin-top:4px">Which days?</div><div style="display:flex;justify-content:space-between">${'MTWTFSS'.split('').map((c,i)=>`<span class="chip ${[0,2,4].includes(i)?'on':''}" style="width:44px;height:44px;border-radius:22px;justify-content:center;padding:0;font-size:15px">${c}</span>`).join('')}</div>
    <div class="meta" style="font-weight:700;margin-top:4px">Time per workout</div><div class="seg"><span>20 min</span><span>30 min</span><span class="on">45 min</span><span>60 min</span></div>
    <div class="meta" style="font-weight:700;margin-top:4px">Where</div><div class="seg"><span class="on">Home</span><span>Gym</span><span>Both</span></div>
    <div class="card">${row('Equipment','Dumbbells to 12 kg, bench, bands','')}${row('Avoid','Knees, lower back','')}${row('Level','Intermediate · 12 push-ups','')}</div>
  </div><div class="foot"><div class="btn">Build my plan</div></div>`);

S('Equipment', 'Presets first (full gym, home with dumbbells) so nobody ticks 30 boxes.', `
  ${hdr('Equipment')}
  <div class="scroll in" style="gap:10px">
    ${opt('Full gym','Machines, racks, cables, free weights',false)}
    ${opt('Home with dumbbells','Dumbbells, a bench, resistance bands',true)}
    ${opt('No equipment','Bodyweight only',false)}
    <div class="sec" style="padding-top:8px"><h2 style="font-size:15px">Fine-tune</h2></div>
    <div class="chips">${[['Dumbbells',1],['Adjustable bench',1],['Resistance bands',1],['Pull-up bar',0],['Kettlebell',0],['Barbell',0],['Yoga mat',1]].map(([c,on])=>`<span class="chip ${on?'on':''}">${on?s('check','#fff',14,2.8):''}${c}</span>`).join('')}</div>
    <div class="card pad" style="padding:12px 14px;display:flex;justify-content:space-between;align-items:center"><div><div class="nm">Heaviest dumbbell</div><div class="meta">So we never ask for more</div></div><div class="step"><span>−</span><em style="min-width:48px">12 kg</em><span>+</span></div></div>
  </div><div class="foot"><div class="btn">Save</div></div>`);

S('Train', 'Today\'s workout first with time and a start button, then the week. Routines below.', `
  <div class="scroll">
    <div class="top"><h1>Train</h1><span class="ib f">${s('chart','#17171B',20)}</span></div>
    <div class="card pad" style="display:flex;flex-direction:column;gap:12px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start"><div><div class="over">TODAY</div><h2 style="font-size:22px;margin-top:2px">Upper body push</h2><div class="meta">5 exercises · about 45 min</div></div>${tile('train','dumb',48)}</div>
      <div>${[['Dumbbell bench press','3 × 10 · 12 kg'],['Shoulder press','3 × 10 · 8 kg'],['Push-ups','3 × 12']].map(([n,v])=>`<div style="display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid #EEEEEA;font-size:15px"><span style="font-weight:600">${n}</span><span class="meta" style="font-size:14px">${v}</span></div>`).join('')}<div style="padding-top:10px;border-top:1px solid #EEEEEA" class="meta">and 2 more</div></div>
      <div class="btn">${s('play','#fff',16)}Start workout</div></div>
    <div class="card pad">${weekCells(['done','rest','done','today','rest','plan','rest'])}</div>
    <div class="sec"><h2>Routines</h2><span class="link">New</span></div>
    <div class="card">${exRow('Upper body push','5 exercises · Mon, Thu')}${exRow('Lower body, knee-safe','6 exercises · Wed, Sat')}</div>
  </div>${capture('e.g. bench 3 × 8 at 50 kg')}${nav('Train')}`);

S('Workout preview', 'Swap or remove any exercise before starting. Warm-up is part of the plan, not optional.', `
  ${hdr('Upper body push', `<span class="ib f">${s('more','#17171B',20,3)}</span>`)}
  <div class="scroll in" style="gap:12px">
    <div style="display:flex;gap:14px" class="meta"><span>${s('clock','#5F6068',14)} 45 min</span><span>5 exercises</span><span>Home</span></div>
    <div class="card">${row('Warm-up','5 min · arm circles, band pull-aparts','',tile('water','flame',40))}</div>
    <div class="card">${[['Dumbbell bench press','3 × 10 · 12 kg'],['Seated shoulder press','3 × 10 · 8 kg'],['Push-ups','3 × 12'],['Lateral raise','3 × 12 · 5 kg'],['Tricep dips on bench','3 × 10']].map(([n,v])=>`<div class="row">${tile('train','dumb',40)}<div class="grow"><div class="rt">${n}</div><div class="meta">${v}</div></div><span class="ib">${s('swap','#5F6068',18)}</span></div>`).join('')}</div>
    <div class="tlink" style="font-size:14px">+ Add exercise</div>
  </div><div class="foot" style="padding-top:8px"><div class="btn">${s('play','#fff',16)}Start workout</div></div>`);

S('Logging a set', 'The next set is pre-filled from last time. One big "Done" per set. Previous set shown for reference.', `
  <div class="hdr"><span class="ib f">${s('down','#17171B',20,2.2)}</span><div class="t">12:40</div><span class="btn2" style="height:40px">Finish</span></div>
  <div class="scroll in" style="gap:12px">
    <div><div class="meta">Exercise 1 of 5</div><h1 style="font-size:26px;line-height:32px">Dumbbell bench press</h1></div>
    <div style="display:flex;gap:8px"><span class="chip">${s('play','#17171B',14)}How to</span><span class="chip">${s('swap','#17171B',14)}Swap</span></div>
    <div class="card">${[['1','12 kg × 10',1],['2','12 kg × 10',1]].map(([n,v])=>`<div class="row" style="min-height:50px"><span class="meta" style="width:44px">Set ${n}</span><div class="grow rt">${v}</div>${checkDot(1,24)}</div>`).join('')}
      <div style="padding:14px;display:flex;flex-direction:column;gap:12px;background:#FAFAF7;border-radius:0 0 26px 26px"><div style="display:flex;justify-content:space-between" class="meta"><span style="font-weight:700;color:#17171B">Set 3</span><span>Last time: 12 kg × 9</span></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${[['kg','12'],['reps','10']].map(([u,v])=>`<div style="display:flex;flex-direction:column;align-items:center;gap:8px;background:#fff;border-radius:20px;padding:12px;box-shadow:var(--shadow)"><div><span style="font-size:32px;font-weight:800" class="num">${v}</span> <span class="meta">${u}</span></div><div style="display:flex;gap:8px"><span class="ib g" style="width:40px;height:40px">${s('minus','#17171B',18,2.4)}</span><span class="ib g" style="width:40px;height:40px">${s('plus','#17171B',18,2.4)}</span></div></div>`).join('')}</div>
      <div class="btn">${s('check','#fff',18,2.8)}Done</div></div></div>
    <div class="meta" style="padding:0 4px">Next: Seated shoulder press, 3 × 10</div>
  </div>`);

S('Rest', 'The rest timer takes over the screen with the next set ready. +30 s or skip, both one tap.', `
  <div style="flex:1;background:#17171B;color:#fff;display:flex;flex-direction:column;align-items:center;padding:110px 24px 40px;gap:20px;position:relative">${statusBar(1)}
    <div style="font-size:15px;font-weight:700;opacity:.7">REST</div>
    <div style="position:relative;width:220px;height:220px"><svg width="220" height="220"><circle cx="110" cy="110" r="100" fill="none" stroke="#2E2E33" stroke-width="12"/><circle cx="110" cy="110" r="100" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-dasharray="${2*Math.PI*100*.62} 999" transform="rotate(-90 110 110)"/></svg><div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:64px;font-weight:800;letter-spacing:-2px" class="num">0:56</div></div>
    <div style="display:flex;gap:12px"><span class="btn2" style="background:#2E2E33;color:#fff">−15 s</span><span class="btn2" style="background:#2E2E33;color:#fff">+30 s</span></div>
    <div style="flex:1"></div>
    <div style="width:100%;background:#26262B;border-radius:22px;padding:16px"><div style="font-size:13px;opacity:.7;font-weight:600">UP NEXT · SET 3 OF 3</div><div style="font-size:18px;font-weight:800;margin-top:4px">Dumbbell bench press</div><div style="font-size:15px;opacity:.8;margin-top:2px">12 kg × 10</div></div>
    <div class="btn" style="width:100%;background:#fff;color:#17171B">Skip rest</div>
  </div>`);

S('How to do it', 'A looping demo, three cues, and what to feel. Easier and harder versions one tap away.', `
  <div class="scroll" style="opacity:.35"><h1>Bench press</h1></div><div class="scrim"></div>
  <div class="sheet" style="top:110px"><div class="grab"></div>
    <div style="height:210px;border-radius:22px;background:${F.train.tint};display:flex;align-items:center;justify-content:center;position:relative"><svg width="220" height="120" viewBox="0 0 220 120"><rect x="20" y="78" width="180" height="12" rx="6" fill="${F.train.data}"/><circle cx="60" cy="62" r="12" fill="${F.train.ink}"/><path d="M72 66h80" stroke="${F.train.ink}" stroke-width="12" stroke-linecap="round"/><path d="M100 62 98 30M130 62 132 30" stroke="${F.train.ink}" stroke-width="8" stroke-linecap="round"/><rect x="80" y="20" width="70" height="10" rx="5" fill="${F.train.ink}"/></svg><span class="pill" style="position:absolute;bottom:12px;left:12px;background:#fff">${s('play','#17171B',12)} Looping</span></div>
    <h2 style="font-size:20px">Dumbbell bench press</h2>
    <div style="display:flex;flex-direction:column;gap:10px">${['Feet flat, shoulder blades pulled back','Lower slowly to chest level, 2 seconds','Press up and slightly in, don\'t lock elbows'].map((x,i)=>`<div style="display:flex;gap:12px;align-items:flex-start"><span style="width:24px;height:24px;border-radius:12px;background:#17171B;color:#fff;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none">${i+1}</span><span style="font-size:15px;font-weight:500;line-height:22px">${x}</span></div>`).join('')}</div>
    <div class="card" style="padding:12px 14px;display:flex;gap:10px"><span class="meta" style="font-weight:700;color:#17171B">You should feel it in</span><span class="meta">Chest, front shoulders</span></div>
    <div style="display:flex;gap:8px"><div class="btn2" style="flex:1">Easier version</div><div class="btn2" style="flex:1">Harder version</div></div></div>`);

S('Swap an exercise', 'Alternatives that work the same muscles with your equipment, safe for your knees and back.', `
  ${hdrX('Swap bench press')}
  <div class="scroll in" style="gap:12px">
    <div class="cbar" style="box-shadow:var(--shadow)">${s('search','#5F6068')}<span class="ph" style="margin-left:10px">Search all exercises</span></div>
    <div class="over" style="padding:4px 4px 0">SAME MUSCLES · YOUR EQUIPMENT</div>
    <div class="card">${[['Push-ups','Bodyweight · easier on wrists with handles'],['Floor press','Dumbbells · kinder to shoulders'],['Incline dumbbell press','Dumbbells and bench'],['Band chest press','Resistance band']].map(([n,v])=>`<div class="row">${tile('train','dumb',40)}<div class="grow"><div class="rt">${n}</div><div class="meta">${v}</div></div></div>`).join('')}</div>
    <div class="seg"><span class="on">Just today</span><span>Always</span></div>
  </div>`);

S('Workout running, on Today', 'Leave mid-workout and a bar keeps time on every tab. One tap to return.', `
  <div class="scroll">${`<div class="top"><div><p class="date">Thursday, 18 December</p><h1>Good evening</h1></div></div>`}
    <div class="card pad" style="display:flex;justify-content:space-between;align-items:center"><div><div class="big">1,120</div><div class="lead" style="font-size:14px;margin-top:4px">kcal left of 2,100</div></div>${ring(.47,92,9,'47%','eaten')}</div>
    <div class="card">${foodRow('carbs','sun','Poha with peanuts','Breakfast · 8:10 AM','320')}${foodRow('fiber','bowl','Dal, 2 rotis and curd','Lunch · 1:30 PM','445')}</div>
  </div>
  <div style="margin:0 16px 4px;background:#17171B;color:#fff;border-radius:22px;padding:10px 10px 10px 16px;display:flex;align-items:center;gap:12px">${tile('train','dumb',36)}<div style="flex:1"><div style="font-size:14px;font-weight:800">Upper body push · 18:32</div><div style="font-size:13px;opacity:.75">Resting · 0:41 · then shoulder press</div></div><span class="ib" style="width:40px;height:40px;background:#2E2E33">${s('chev','#fff',18,2.4)}</span></div>
  ${capture()}${nav('Today')}`);

S('Saying your sets', 'Hands full at the gym? Say it. Ripe turns speech into sets and fills the workout.', `
  <div class="scroll" style="opacity:.35"><h1>Train</h1></div>
  <div class="sheet" style="top:250px;gap:16px"><div class="grab"></div>
    <div style="display:flex;align-items:center;gap:10px"><i style="width:10px;height:10px;border-radius:5px;background:${F.train.data}"></i><span class="nm">Listening…</span></div>
    <p style="font-size:24px;line-height:32px;font-weight:700">"Squats 3 sets of 8 at 40, then leg press <span style="color:var(--t3)">2 by 12 at 80</span>"</p>
    <div class="card">${[['Goblet squat','3 × 8 · 40 kg'],['Leg press','2 × 12 · 80 kg']].map(([a,b])=>`<div class="row">${tile('train','dumb',40)}<div class="grow"><div class="rt">${a}</div><div class="meta">${b}</div></div>${s('check','#17171B',18,2.6)}</div>`).join('')}</div>
    <div style="flex:1"></div>
    <div style="display:flex;justify-content:center;gap:4px;align-items:center;height:40px">${[10,18,30,22,36,16,28,12,24,34,14,20,8].map(h=>`<i style="width:5px;height:${h}px;border-radius:3px;background:#17171B"></i>`).join('')}</div>
    <div style="display:flex;gap:10px"><div class="btn2 lg" style="flex:1">Cancel</div><div class="btn" style="flex:2">Add 5 sets</div></div></div>`);

S('Workout done', 'Specific praise ("2 kg more than last week"), not confetti. Effort rating tunes the next one.', `
  <div class="scroll" style="padding-top:90px;gap:16px">
    <div style="width:64px;height:64px;border-radius:20px;background:${F.train.tint};display:flex;align-items:center;justify-content:center">${s('check',F.train.ink,30,2.6)}</div>
    <h1 class="q">Upper body push, done</h1>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${[['Time','46 min'],['Sets','15'],['Volume','3,240 kg']].map(([a,b])=>`<div class="card" style="padding:12px 14px"><div class="meta">${a}</div><div class="k" style="font-size:18px">${b}</div></div>`).join('')}</div>
    <div class="card pad" style="display:flex;gap:12px;align-items:center">${tile('carbs','star',40)}<div><div class="nm">Shoulder press: 10 kg, up from 8</div><div class="meta">Your first increase in 3 weeks</div></div></div>
    <div><div class="nm" style="margin-bottom:10px">How hard was it?</div><div class="seg"><span>Easy</span><span class="on">Just right</span><span>Too hard</span></div></div>
    <div style="flex:1"></div><div class="btn">Done</div><div class="tlink">Add a note</div></div>`);

S('New routine', 'Name it, add exercises from a list, set sets and reps once. Reorder with the handle.', `
  ${hdrX('New routine', '<span class="btn2" style="height:40px">Save</span>')}
  <div class="scroll in" style="gap:12px">
    <div class="card pad" style="font-size:20px;font-weight:800">Pull day<i style="display:inline-block;width:2px;height:22px;background:#17171B;vertical-align:-4px"></i></div>
    <div class="card">${[['Lat pulldown','3 × 10'],['Seated cable row','3 × 10'],['Face pull','3 × 15'],['Hammer curl','3 × 12']].map(([n,v])=>`<div class="row"><span style="display:flex;flex-direction:column;gap:3px;opacity:.5">${'<i style="width:14px;height:2px;background:#17171B"></i>'.repeat(3)}</span><div class="grow"><div class="rt">${n}</div><div class="meta">${v}</div></div><div class="step"><span>−</span><em>3</em><span>+</span></div></div>`).join('')}</div>
    <div class="btn2 lg">${s('plus','#17171B',18,2.4)}Add exercise</div>
    <div class="meta" style="font-weight:700;margin-top:4px">Repeat on</div><div style="display:flex;justify-content:space-between">${'MTWTFSS'.split('').map((c,i)=>`<span class="chip ${[1,4].includes(i)?'on':''}" style="width:44px;height:44px;border-radius:22px;justify-content:center;padding:0">${c}</span>`).join('')}</div>
  </div>`);

S('History', 'Grouped by week, each workout one line with its highlight. Tap for the full log.', `
  ${hdr('History')}
  <div class="scroll in" style="gap:12px">
    <div class="card pad" style="display:flex;justify-content:space-between"><div><div class="meta">This month</div><div style="font-size:24px;font-weight:800">11 workouts</div></div><div style="text-align:right"><div class="meta">Total</div><div style="font-size:24px;font-weight:800">8 h 20</div></div></div>
    ${[['THIS WEEK',[['Upper body push','Thu · 46 min','Shoulder press +2 kg'],['Lower body, knee-safe','Tue · 52 min','']]],['LAST WEEK',[['Upper body push','Thu · 44 min',''],['Lower body, knee-safe','Tue · 50 min','Hip thrust 60 kg, best yet'],['Walk','Sun · 40 min · 4.2 km','']]]].map(([h,rs])=>`<div class="over" style="padding:4px 4px 0">${h}</div><div class="card">${rs.map(([a,b,c])=>`<div class="row">${tile(a==='Walk'?'water':'train',a==='Walk'?'walk':'dumb',40)}<div class="grow"><div class="rt">${a}</div><div class="meta">${b}</div>${c?`<div style="font-size:13px;font-weight:700;margin-top:2px">${c}</div>`:''}</div>${s('chev','#75767E',16)}</div>`).join('')}</div>`).join('')}
  </div>`);

S('Strength and body', 'One lift or measure at a time with its trend in words. Switch with the chips above.', `
  ${hdr('Progress')}
  <div class="scroll in" style="gap:14px">
    <div class="chips" style="flex-wrap:nowrap;overflow:hidden">${['Shoulder press','Bench press','Squat','Bodyweight'].map((c,i)=>`<span class="chip ${i===0?'on':''}">${c}</span>`).join('')}</div>
    <div class="card pad"><div class="meta">Best set</div><div style="display:flex;align-items:baseline;gap:8px"><span style="font-size:32px;font-weight:800">10 kg</span><span class="meta">× 10 reps</span></div><div style="margin-top:14px">${line([6,6,6,7,7,8,8,8,8,10],310,110)}</div><div style="display:flex;justify-content:space-between" class="meta"><span>Oct</span><span>Nov</span><span>Dec</span></div><p class="meta" style="margin-top:10px">Up 4 kg in 10 weeks. Steady, keep going.</p></div>
    <div class="seg"><span>1 month</span><span class="on">3 months</span><span>Year</span></div>
    <div class="card">${row('Push-ups in a row','12 → 18','')}${row('Workouts per week','2.8 on average','')}</div>
  </div>`);
