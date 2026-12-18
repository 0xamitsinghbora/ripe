const D = {bg:'#111113', surface:'#1B1B1F', fill:'#26262B', ink:'#F2F2F4', t2:'#A7A8B0', t3:'#8C8D95'};

S('See your future self', N(
  'Drag along your weight path and your own character changes body type at each step. Picturing a concrete future self makes people more likely to stick with long-term goals.',
  'Only real steps from your body-type bands are shown. No airbrushed "after" photos.',
  'Every point carries a date, so 72 kg becomes "around February", not just a number.',
  'Tucked one tap inside Progress, not pushed on Today, so it motivates without nagging.'), `
  ${hdr('You at your goal')}
  <div class="scroll in" style="gap:14px">
    <div class="card" style="height:400px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:16px;overflow:hidden;position:relative">
      <span class="pill" style="position:absolute;top:16px;left:16px;background:#17171B;color:#fff">72 kg · around February</span>
      ${tw('female_fit_never',330)}</div>
    <div style="padding:0 6px"><div style="position:relative;height:28px"><div style="position:absolute;left:0;right:0;top:12px;height:4px;border-radius:2px;background:#DCDCD8"></div><div style="position:absolute;left:0;width:55%;top:12px;height:4px;border-radius:2px;background:#17171B"></div><div style="position:absolute;left:55%;top:2px;width:24px;height:24px;margin-left:-12px;border-radius:12px;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.25)"></div></div>
    <div style="display:flex;justify-content:space-between" class="meta"><span>Today · 77 kg</span><span>Goal · 68 kg</span></div></div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${[['female_average_never','Now'],['female_fit_never','Feb'],['female_fit_beginner','April']].map(([f,l],i)=>`<div class="card" style="height:96px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;overflow:hidden;padding-bottom:6px;${i===1?'box-shadow:0 0 0 2px #17171B':''}">${tw(f,74)}<span class="meta" style="font-size:12px">${l}</span></div>`).join('')}</div>
  </div>`);

S('A milestone that means something', N(
  'Celebrates 5% lost, a point where health markers typically start to improve, instead of arbitrary round numbers.',
  'Says why it matters to you: for PCOS, this is often when cycles become more regular.',
  'Your character, one calm moment, then it gets out of the way. No confetti on every log.',
  'Sharing is optional and private by default. The main action is simply "Keep going".'), `
  <div class="scroll" style="padding-top:70px;gap:16px;align-items:center;text-align:center">
    <div style="position:relative;width:260px;height:300px;display:flex;align-items:flex-end;justify-content:center">
      <svg width="260" height="260" style="position:absolute;top:10px"><circle cx="130" cy="130" r="118" fill="none" stroke="#EEEEEA" stroke-width="10"/><circle cx="130" cy="130" r="118" fill="none" stroke="#17171B" stroke-width="10" stroke-linecap="round" stroke-dasharray="${2*Math.PI*118*.27} 999" transform="rotate(-90 130 130)"/></svg>
      ${tw('female_average_beginner',280,'position:relative')}</div>
    <p class="over">MILESTONE · 1 OF 4</p>
    <h1 class="q">You've lost 5% of your body weight</h1>
    <p class="lead">80.4 to 76.4 kg in 7 weeks. For PCOS, this is often when cycles start to settle and energy improves.</p>
    <div style="flex:1"></div>
  </div><div class="foot"><div class="btn">Keep going</div><div class="tlink">Share privately</div></div>`);

S('A plateau, explained', N(
  'Plateaus are where most people quit. The app names it first, before you start doubting yourself.',
  'Shows the trend with the water-weight noise, so you can see fat loss may still be happening underneath.',
  'Recommends patience first; a small change is offered, never an automatic cut.',
  'Waist is shown alongside: it often keeps dropping while the scale stalls.'), `
  ${hdr('Progress')}
  <div class="scroll in" style="gap:14px">
    <div class="card pad" style="display:flex;flex-direction:column;gap:10px">
      <div class="over">12 DAYS AT ABOUT 76.4 KG</div>
      <h2 style="font-size:20px;line-height:26px">This is normal, and it usually breaks on its own</h2>
      <div style="margin-top:4px">${line([77.2,76.9,76.6,76.5,76.8,76.3,76.6,76.2,76.7,76.4,76.5,76.3,76.6,76.4],310,100)}</div>
      <p class="meta" style="line-height:19px">Water shifts of up to 1.5 kg can hide fat loss for 2 to 3 weeks, especially before your period.</p></div>
    <div class="card">${row('Waist','83 → 82 cm in the same 12 days','',tile('fiber','ruler',40))}</div>
    <div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div class="nm">What would you like to do?</div>
      ${opt('Keep going as I am','Recommended. Check again on Monday',true)}
      ${opt('Eat 100 kcal less','2,100 → 2,000 a day',false)}</div>
  </div>`);

S('Coming back after a break', N(
  'No guilt, no "you missed 5 days". It simply welcomes you back.',
  'The streak is paused, not lost. Breaks are part of real life.',
  'One tap fills the gap with your usual meals, so your week still makes sense. Or skip it.',
  'Your target picks up where it was. No punishment week.'), `
  <div class="scroll" style="padding-top:80px;gap:16px">
    ${avatar('female_average_never',72)}
    <h1 class="q">Good to see you again</h1>
    <p class="lead">You were away 5 days. Nothing is lost: your streak is paused at 12.</p>
    <div class="card pad" style="display:flex;flex-direction:column;gap:12px"><div class="nm">Fill in the days you missed?</div>
      ${opt('Mostly my usual meals','We\'ll add your usual day for each, editable',true)}
      ${opt('Leave them empty','They won\'t count toward averages',false)}</div>
    <div style="flex:1"></div>
  </div><div class="foot"><div class="btn">Start today</div></div>`);

S('Pausing the plan', N(
  'Sick, travelling or a hard week? A pause is a first-class option, not quitting.',
  'Says exactly what changes: target switches to maintenance, reminders go quiet, streak freezes.',
  'An automatic restart date, so the pause can\'t silently become forever.',
  'Logging still works if you want it; nothing is locked.'), `
  ${hdrX('Pause my plan')}
  <div class="scroll in" style="gap:14px">
    <h1 class="q">Take a break, keep your progress</h1>
    <div class="chips">${['Unwell','Travelling','Festival','Busy week','Something else'].map((c,i)=>`<span class="chip ${i===0?'on':''}">${c}</span>`).join('')}</div>
    <div class="card pad" style="display:flex;flex-direction:column;gap:12px"><div class="over">WHILE PAUSED</div>${[['Target','2,100 → 2,550 kcal, to recover'],['Reminders','Off'],['Streak','Frozen at 12 days'],['Workouts','Skipped, no catch-up']].map(([a,b])=>`<div style="display:flex;justify-content:space-between;font-size:15px"><span style="font-weight:600">${a}</span><span class="meta" style="font-size:14px">${b}</span></div>`).join('')}</div>
    <div><div class="meta" style="font-weight:700;margin-bottom:8px">Restart on</div><div class="seg"><span>In 3 days</span><span class="on">Monday</span><span>Pick a date</span></div></div>
  </div><div class="foot"><div class="btn">Pause until Monday</div></div>`);

S('Festival week', N(
  'Diwali is not a failure to manage. The plan plans for it, before you ask.',
  'Moves a little from the week before to festival days, so sweets fit and the month still works.',
  'The tone is "enjoy it". No warnings next to mithai.',
  'Practical: lighter dinners around the big days, and the sweets you actually eat are one tap to log.'), `
  ${hdr('Food')}
  <div class="scroll in" style="gap:14px">
    <div class="card pad" style="background:${F.carbs.tint};box-shadow:none;color:${F.carbs.ink};display:flex;flex-direction:column;gap:10px"><div class="over" style="color:${F.carbs.ink}">DIWALI IS ON THURSDAY</div><div style="font-size:20px;line-height:26px;font-weight:800">We've made room for it</div><p style="font-size:14px;font-weight:500;line-height:20px">100 less on the 4 days before, so Thursday and Friday have 600 extra each. Your month stays on track.</p><div style="display:flex;gap:8px"><span class="btn sm" style="height:40px">Sounds good</span><span class="chip" style="box-shadow:none">No thanks</span></div></div>
    <div class="card pad"><div class="meta">This week, per day</div><div style="margin-top:12px">${bars([2000,2000,2000,2700,2700,2100,2100],2900,3)}</div></div>
    <div class="sec"><h2>Quick add</h2></div>
    <div class="chips">${[['Kaju katli','46 each'],['Gulab jamun','150 each'],['Laddoo','185 each'],['Namak para','130 a bowl']].map(([a,b])=>`<span class="chip">${a} <span class="meta">${b}</span></span>`).join('')}</div>
  </div>`);

S('Reading a restaurant menu', N(
  'Point the camera at a menu and the best picks for your day are marked, from what\'s actually on it.',
  'Each pick says why in a few words: "high protein", "fits your 1,120 left".',
  'Calories are honest ranges for restaurant food, not false precision.',
  'Tapping a dish logs it as planned, so after dinner you just confirm.'), `
  <div style="height:300px;background:#EDE6D6;position:relative;overflow:hidden;padding:70px 30px 0">${statusBar()}
    <div style="background:#FBF7EE;border-radius:6px;padding:16px 18px;transform:rotate(-2deg);box-shadow:0 6px 20px rgba(0,0,0,.12);font-family:Georgia,serif">${['Tandoori paneer tikka','Dal makhani','Butter chicken','Chicken tikka','Garlic naan','Jeera rice'].map((x,i)=>`<div style="display:flex;justify-content:space-between;font-size:14px;padding:4px 0;${[0,3].includes(i)?'background:rgba(23,23,27,.08);margin:0 -6px;padding:4px 6px;border-radius:4px;font-weight:700':''}"><span>${x}</span><span>₹ ${[320,280,380,340,90,160][i]}</span></div>`).join('')}</div></div>
  <div class="sheet" style="top:270px;gap:12px"><div class="grab"></div>
    <div><div class="meta">1,120 kcal left today</div><h2 style="font-size:20px">Best picks for you</h2></div>
    <div class="card">${[['Chicken tikka','6 pieces · 360 to 420 kcal','45 g protein'],['Tandoori paneer tikka','6 pieces · 420 to 480 kcal','28 g protein'],['Dal makhani, half portion','280 to 340 kcal','Pairs well with 1 roti']].map(([a,b,c],i)=>`<div class="row">${tile(['protein','protein','fiber'][i],['flame','egg','bowl'][i],40)}<div class="grow"><div class="rt">${a}</div><div class="meta">${b}</div><div style="font-size:13px;font-weight:700;margin-top:2px">${c}</div></div><span class="ib g" style="width:36px;height:36px">${s('plus','#17171B',16,2.4)}</span></div>`).join('')}</div>
    <p class="meta" style="padding:0 4px">Butter chicken fits too, at about 700 kcal; skip the naan.</p></div>`);

S('Swipe and long-press', N(
  'Swipe a meal left to delete. It goes at once, and Undo appears. No confirmation dialog.',
  'Long-press for the things people do weekly: move to another meal, copy to tomorrow, save as usual.',
  'The pressed row lifts slightly and the rest dims, so it\'s clear what the menu acts on.',
  'Every gesture has a visible twin in the meal screen, so nothing is hidden behind a gesture.'), `
  <div class="scroll">
    <div class="top"><div><p class="date">Thursday, 18 December</p><h1>Good evening</h1></div></div>
    <div class="sec"><h2>Eaten today</h2><span class="meta">980 kcal</span></div>
    <div class="card" style="overflow:hidden">
      <div style="display:flex"><div class="row" style="flex:none;width:100%;transform:translateX(-84px);background:#fff">${tile('carbs','sun')}<div class="grow"><div class="rt">Poha with peanuts</div><div class="meta">Breakfast · 8:10 AM</div></div><span class="k">320</span></div><div style="margin-left:-84px;width:84px;background:#2B2C31;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:12px;font-weight:700">${s('trash','#fff',18)}Delete</div></div>
      ${foodRow('fiber','bowl','Dal, 2 rotis and curd','Lunch · 1:30 PM','445')}${foodRow('protein','apple','Apple and almonds','Snack · 5:00 PM','215')}</div>
  </div>
  <div class="scrim" style="background:rgba(20,20,28,.28)"></div>
  <div style="position:absolute;left:16px;right:16px;top:440px;display:flex;flex-direction:column;gap:10px">
    <div class="card" style="transform:scale(1.02);box-shadow:0 18px 40px rgba(0,0,0,.18)">${foodRow('protein','apple','Apple and almonds','Snack · 5:00 PM','215')}</div>
    <div class="card" style="width:250px;box-shadow:0 18px 40px rgba(0,0,0,.18)">${[['repeat','Copy to tomorrow'],['swap','Move to dinner'],['star','Save as usual snack'],['edit','Change amount'],['trash','Delete']].map(([i,a])=>`<div class="row" style="min-height:48px;gap:12px">${s(i,'#17171B',18)}<span class="rt" style="font-size:15px">${a}</span></div>`).join('')}</div></div>`);

S('Portions you can picture', N(
  'Portions in kitchen objects people own: katori, glass, tablespoon, palm. Nobody weighs dal at dinner.',
  'Roti size by diameter, drawn to scale on screen. Place a roti on the phone if unsure.',
  'Every choice converts to grams quietly, visible for people who want it.',
  'Your choice is remembered per food: your rotis are always "medium".'), `
  ${hdr('Roti')}
  <div class="scroll in" style="gap:14px">
    <div class="nm">Which size are your rotis?</div>
    <div style="display:flex;justify-content:space-around;align-items:flex-end;height:150px">${[['Small','15 cm',90,'70'],['Medium','18 cm',110,'100'],['Large','22 cm',136,'140']].map(([a,b,d,k],i)=>`<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><div style="width:${d}px;height:${d}px;border-radius:${d}px;background:radial-gradient(circle at 40% 40%,#F0D9A8,#D9B275);${i===1?'box-shadow:0 0 0 3px #fff,0 0 0 5px #17171B':''}"></div><span style="font-size:14px;font-weight:${i===1?800:600}">${a}</span><span class="meta" style="font-size:12px">${b} · ${k} kcal</span></div>`).join('')}</div>
    <div class="card pad" style="display:flex;justify-content:space-between;align-items:center"><span class="nm">How many?</span><div class="step"><span>−</span><em>2</em><span>+</span></div></div>
    <div class="nm" style="margin-top:4px">Handy measures</div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">${[['bowl','1 katori','150 ml'],['drop','1 glass','250 ml'],['fork','1 tbsp','15 ml'],['user','1 palm','about 100 g']].map(([i,a,b])=>`<div class="card" style="padding:12px 6px;display:flex;flex-direction:column;align-items:center;gap:4px">${s(i,'#5F6068',22)}<span style="font-size:13px;font-weight:700">${a}</span><span class="meta" style="font-size:11px">${b}</span></div>`).join('')}</div>
    <p class="meta" style="text-align:center">2 medium rotis · about 80 g · 200 kcal</p>
  </div>`);

S('Widgets on the home screen', N(
  'The most common actions happen without opening the app: water +1 and "log usual breakfast".',
  'The calorie widget shows what is left, the only number that changes a decision.',
  'During a workout, the rest timer lives on the lock screen and in the notification shade.',
  'Widgets follow the phone\'s light or dark mode and the same soft colours.'), `
  <div style="flex:1;background:linear-gradient(160deg,#C9D3D8,#A9B5BE 60%,#8E9BA6);padding:70px 18px 0;display:flex;flex-direction:column;gap:14px;position:relative">${statusBar()}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      <div style="background:#fff;border-radius:24px;padding:14px;height:160px;display:flex;flex-direction:column;justify-content:space-between"><div style="display:flex;justify-content:space-between;align-items:flex-start"><div><div class="meta" style="font-size:12px">Left today</div><div style="font-size:28px;font-weight:800;letter-spacing:-1px">1,120</div></div>${ring(.47,44,5,'','')}</div><div style="display:flex;flex-direction:column;gap:4px">${[['protein',37,110],['carbs',138,240],['fat',33,70]].map(([k,v,t])=>`<div class="bar g" style="height:5px;margin:0"><i style="width:${v/t*100}%;background:${F[k].data}"></i></div>`).join('')}</div></div>
      <div style="background:#fff;border-radius:24px;padding:14px;height:160px;display:flex;flex-direction:column;justify-content:space-between"><div class="meta" style="font-size:12px">Water</div><div style="font-size:28px;font-weight:800">1.2 <span class="meta">of 2.5 L</span></div><div style="height:44px;border-radius:22px;background:${F.water.tint};color:${F.water.ink};display:flex;align-items:center;justify-content:center;gap:6px;font-weight:800">${s('plus',F.water.ink,16,2.6)}Glass</div></div></div>
    <div style="background:#fff;border-radius:24px;padding:12px 12px 12px 16px;display:flex;align-items:center;gap:12px">${tile('carbs','sun',40)}<div style="flex:1"><div style="font-size:14px;font-weight:800">Usual breakfast?</div><div class="meta" style="font-size:12px">Poha with peanuts · 320</div></div><span class="btn sm" style="height:38px;font-size:14px">Log</span></div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:18px;padding:10px 8px">${Array.from({length:8},(_,i)=>`<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><i style="width:56px;height:56px;border-radius:16px;background:rgba(255,255,255,.55)"></i><i style="width:40px;height:6px;border-radius:3px;background:rgba(255,255,255,.6)"></i></div>`).join('')}</div>
    <div style="margin-top:auto;margin-bottom:30px;background:rgba(23,23,27,.9);color:#fff;border-radius:22px;padding:12px 14px;display:flex;align-items:center;gap:12px">${tile('train','timer',36)}<div style="flex:1"><div style="font-size:14px;font-weight:800">Rest · 0:41</div><div style="font-size:12px;opacity:.75">Next: shoulder press, 10 kg × 10</div></div><span class="pill" style="background:#2E2E33;color:#fff">Skip</span></div>
  </div>`);

S('Logging from a notification', N(
  'The reminder carries the answer: "Same lunch as usual?" Tap Log and you never open the app.',
  'A second button opens the capture bar ready to type, for days that are different.',
  'After logging, the notification updates in place with what is left, then clears itself.',
  'If you ignore one kind of reminder for a week, it stops on its own.'), `
  <div style="flex:1;background:#2C2C33;padding:60px 14px 0;display:flex;flex-direction:column;gap:10px;position:relative">${statusBar(1)}
    <div style="color:#fff;font-size:15px;font-weight:600;padding:0 6px;opacity:.8">Thursday, 18 December</div>
    <div style="background:rgba(255,255,255,.94);border-radius:24px;padding:14px 16px;display:flex;flex-direction:column;gap:12px">
      <div style="display:flex;gap:10px;align-items:center"><div class="tile" style="width:28px;height:28px;border-radius:8px;background:#17171B">${s('leaf','#fff',15)}</div><span style="font-size:13px;font-weight:700">Ripe</span><span class="meta" style="font-size:12px">now</span></div>
      <div><div style="font-size:16px;font-weight:800">Same lunch as usual?</div><div style="font-size:14px;font-weight:500;margin-top:2px">Dal, 2 rotis and curd · 445 kcal</div></div>
      <div style="display:flex;gap:8px"><span class="btn sm" style="flex:1;height:42px">Log it</span><span class="btn2" style="flex:1;height:42px;background:#E6E6E2">Something else</span></div></div>
    <div style="background:rgba(255,255,255,.94);border-radius:24px;padding:14px 16px;display:flex;gap:12px;align-items:center;opacity:.95"><div class="tile" style="width:28px;height:28px;border-radius:8px;background:#17171B">${s('check','#fff',15,2.6)}</div><div style="flex:1"><div style="font-size:14px;font-weight:800">Lunch logged</div><div class="meta" style="font-size:13px">1,120 kcal left · 73 g protein to go</div></div><span class="meta" style="font-size:12px">Undo</span></div>
    <p style="color:#fff;opacity:.6;font-size:13px;text-align:center;margin-top:6px">After tapping "Log it", the same card updates in place.</p>
  </div>`);

S('Large text, still easy', N(
  'At the largest text sizes, Today stacks instead of shrinking: macros go one per row and numbers wrap rather than clip.',
  'The one main action stays reachable at the bottom; nothing important moves under the keyboard.',
  'Labels stay next to numbers, so colour is never the only cue.',
  'Tap targets grow with the text. Nothing is ever below 44 points.'), `
  <div class="scroll" style="gap:14px">
    <div><p class="date" style="font-size:20px">Thursday, 18 Dec</p><h1 style="font-size:44px;line-height:50px">Good evening</h1></div>
    <div class="card pad" style="display:flex;flex-direction:column;gap:6px"><div class="big" style="font-size:72px;line-height:76px">1,120</div><div class="lead" style="font-size:22px;line-height:30px">kcal left of 2,100</div></div>
    ${[['Protein','protein',37,110],['Carbs','carbs',138,240]].map(([n,k,v,t])=>`<div class="m" style="background:${F[k].tint};color:${F[k].ink};padding:16px 18px"><div style="font-size:20px;font-weight:700">${n}</div><div style="font-size:28px;font-weight:800">${v} <span style="font-size:20px;font-weight:600">of ${t} g</span></div><div class="bar" style="height:8px"><i style="width:${v/t*100}%;background:${F[k].data}"></i></div></div>`).join('')}
  </div><div class="capture" style="padding-bottom:30px"><div class="cbar" style="padding:6px 6px 6px 22px"><span class="ph" style="font-size:22px">e.g. 2 rotis</span><span class="ib" style="width:56px;height:56px;border-radius:28px;background:#17171B">${s('up','#fff',24,2.4)}</span></div></div>`);

S('Late-night logging', N(
  'After 9 PM, Ripe follows the phone into dark mode with dimmer surfaces, kind to tired eyes.',
  'Evening adds one thing: tomorrow\'s breakfast, ready to prepare tonight.',
  'No new insights or nudges at night. Just log and go to sleep.',
  'The capture bar remembers the meal slot: at 10 PM a snack, not breakfast.'), `
  <div style="flex:1;display:flex;flex-direction:column;background:${D.bg};color:${D.ink}">${statusBar(1)}
  <div class="scroll" style="gap:14px">
    <div><p class="date" style="color:${D.t2}">Thursday, 10:40 PM</p><h1>Good night</h1></div>
    <div style="background:${D.surface};border-radius:26px;padding:18px;display:flex;justify-content:space-between;align-items:center;box-shadow:0 0 0 1px rgba(255,255,255,.06)"><div><div class="big" style="color:${D.ink}">160</div><div style="font-size:14px;color:${D.t2};margin-top:4px;font-weight:500">kcal left · a good day</div></div><div style="position:relative;width:92px;height:92px"><svg width="92" height="92"><circle cx="46" cy="46" r="41" fill="none" stroke="#2A2A30" stroke-width="9"/><circle cx="46" cy="46" r="41" fill="none" stroke="${D.ink}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${2*Math.PI*41*.92} 999" transform="rotate(-90 46 46)"/></svg></div></div>
    <div style="background:${D.surface};border-radius:26px;padding:14px;display:flex;gap:12px;align-items:center;box-shadow:0 0 0 1px rgba(255,255,255,.06)"><div class="tile" style="background:#372B1B">${s('sun','#FBE2BF',20)}</div><div style="flex:1"><div style="font-size:11px;font-weight:800;letter-spacing:1px;color:${D.t2}">TOMORROW · BREAKFAST</div><div style="font-size:16px;font-weight:700">Moong dal chilla</div><div style="font-size:13px;color:${D.t2};font-weight:500">Soak dal tonight · 2 min</div></div></div>
  </div>
  <div class="capture"><div class="cbar" style="background:${D.surface};box-shadow:0 0 0 1px rgba(255,255,255,.09)"><span class="ph" style="color:${D.t3}">Late snack?</span><span class="ib">${s('cam',D.t2)}</span><span class="ib" style="background:${D.ink}">${s('up','#141416',18,2.4)}</span></div></div>
  <nav>${[['home','Today'],['fork','Food'],['dumb','Train'],['user','You']].map(([i,l]) => `<a style="color:${l==='Today'?D.ink:D.t3}">${s(i,'currentColor',22,l==='Today'?2.3:1.8)}${l}</a>`).join('')}</nav></div>`);

S('Goal reached, what next', N(
  'The moment people stop using diet apps. Ripe celebrates once, then offers a calm next chapter.',
  'Maintenance is framed as a skill: a new, higher target with a buffer zone of ±1 kg, not a finish line.',
  'Your character at the goal, the same one from onboarding. The story closes the loop.',
  'Other goals are offered, but "Keep this weight" is the default.'), `
  <div class="scroll" style="padding-top:56px;gap:14px">
    <div class="card" style="height:300px;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;position:relative;background:${F.fiber.tint};box-shadow:none"><span class="pill" style="position:absolute;top:16px;left:16px;background:#fff;color:${F.fiber.ink}">68.0 kg · 17 weeks</span>${tw('female_fit_beginner',280)}</div>
    <h1 class="q">You made it. Now let's keep it.</h1>
    <div class="card" style="overflow:hidden">${row('Keep this weight','2,450 kcal a day · stay within 67 to 69 kg','',`<div class="radio on">${s('check','#fff',14,3)}</div>`)}${row('Get stronger','Small surplus, 4 workouts a week','',`<div class="radio"></div>`)}${row('Lose a little more','Set a new goal','',`<div class="radio"></div>`)}</div>
  </div><div class="foot"><div class="btn">Start maintenance</div></div>`);

S('Camera access turned off', N(
  'Explains what the camera is for, in one line, before sending anyone to settings.',
  'Never a dead end: typing and saying a meal are right there and work now.',
  '"Open settings" goes straight to Ripe\'s permission page, not the settings home.',
  'Asked once. If people choose not to, the camera button quietly becomes a gallery picker.'), `
  ${hdrX('Snap a meal')}
  <div class="scroll in" style="gap:16px;padding-top:30px">
    <div style="width:72px;height:72px;border-radius:24px;background:#EEEEEA;display:flex;align-items:center;justify-content:center">${s('cam','#5F6068',32,2)}</div>
    <h1 class="q">Camera is off for Ripe</h1>
    <p class="lead">Ripe uses it only when you snap a plate or a barcode. Photos stay private.</p>
    <div class="btn2 lg">Open Ripe's camera setting</div>
    <div class="sec" style="padding-top:10px"><h2>Log it another way</h2></div>
    <div class="card">${row('Type it','"2 rotis and dal" is enough','',`<span class="ib g">${s('edit','#17171B')}</span>`)}${row('Say it','Handy while you cook','',`<span class="ib g">${s('mic','#17171B')}</span>`)}${row('Pick from gallery','Use a photo you took','',`<span class="ib g">${s('box','#17171B')}</span>`)}</div>
  </div>`);
