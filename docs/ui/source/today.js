const hero = (left, of, pct, p, c, f) => `<div class="card pad" style="display:flex;flex-direction:column;gap:18px">
  <div style="display:flex;justify-content:space-between;align-items:center"><div><div class="big">${left}</div><div class="lead" style="font-size:14px;margin-top:4px">kcal left of ${of}</div></div>${ring(pct,92,9,Math.round(pct*100)+'%','eaten')}</div>
  <div class="macros">${macro('Protein','protein',p,110)}${macro('Carbs','carbs',c,240)}${macro('Fat','fat',f,70)}</div></div>`;
const mini = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
  <div class="card" style="padding:12px 12px 12px 14px;display:flex;align-items:center;gap:8px"><div style="flex:1;min-width:0"><div class="meta">Water, L</div><div class="k">1.2 <span class="meta">/ 2.5</span></div></div><span class="ib g" style="width:36px;height:36px">${s('minus','#17171B',16,2.4)}</span><span class="ib" style="width:36px;height:36px;background:${F.water.tint}">${s('plus',F.water.ink,16,2.4)}</span></div>
  <div class="card" style="padding:12px 14px;display:flex;align-items:center;gap:8px"><div style="flex:1"><div class="meta">Weight</div><div class="k">77.0 <span class="meta">kg</span></div></div><span class="meta" style="font-weight:700">−0.4 this wk</span></div></div>`;
const eaten = `<div class="card">${foodRow('carbs','sun','Poha with peanuts','Breakfast · 8:10 AM','320')}${foodRow('fiber','bowl','Dal, 2 rotis and curd','Lunch · 1:30 PM','445')}${foodRow('protein','apple','Apple and almonds','Snack · 5:00 PM','215')}</div>`;
const todayTop = (greet='Good evening') => `<div class="top"><div><p class="date">Thursday, 18 December</p><h1>${greet}</h1></div><span class="pill" style="background:${F.carbs.tint};color:${F.carbs.ink};margin-bottom:6px">12-day streak</span></div>`;

S('Today, first day', 'Nothing to show yet, so the screen teaches the one thing to do: log a meal, three ways.', `
  <div class="scroll">
    <div><p class="date">Monday, 1 December</p><h1>Good morning</h1></div>
    <div class="card pad" style="display:flex;justify-content:space-between;align-items:center"><div><div class="big">2,100</div><div class="lead" style="font-size:14px;margin-top:4px">kcal to eat today</div></div>${ring(0,92,9,'0%','eaten')}</div>
    <div class="card pad" style="display:flex;flex-direction:column;gap:14px"><h2>Log your first meal</h2>${[['cam','Snap your plate','We read what is on it'],['edit','Type it','"2 rotis and dal" is enough'],['mic','Say it','Handy while you cook']].map(([i,a,b])=>`<div style="display:flex;gap:12px;align-items:center"><span class="ib g">${s(i,'#17171B')}</span><div><div class="nm">${a}</div><div class="meta">${b}</div></div></div>`).join('')}</div>
    <div class="card" style="padding:14px;display:flex;gap:12px;align-items:center">${tile('train','dumb',48)}<div style="flex:1"><div class="nm">First workout: Full body</div><div class="meta">30 min · no equipment</div></div>${s('chev','#75767E',16)}</div>
    <div style="flex:1;display:flex;align-items:flex-end;justify-content:center;padding-bottom:4px">${s('down','#75767E',22,2.2)}</div>
  </div>${capture()}${nav('Today')}`);

S('Today', 'Three things only: what is left, what is next, what you ate. Water and weight are one tap each.', `
  <div class="scroll">${todayTop()}${hero('1,120','2,100',.47,37,138,33)}${mini}
    <div class="card" style="padding:14px;display:flex;gap:12px;align-items:center">${tile('train','moon',52)}<div style="flex:1;min-width:0"><div class="over">UP NEXT · DINNER</div><div class="nm" style="margin:2px 0">Paneer bhurji and rotis</div><div class="meta">610 kcal · from your plan</div></div><span class="btn sm">Log it</span></div>
    <div class="sec"><h2>Eaten today</h2><span class="meta">980 kcal</span></div>${eaten}
  </div>${capture()}${nav('Today')}`);

S('Typing a meal', 'Your usual meals appear as you type, so "da" finds yesterday\'s lunch. One tap logs it.', `
  <div class="scroll" style="filter:blur(0);opacity:.35">${todayTop()}${hero('1,120','2,100',.47,37,138,33)}</div>
  <div class="sheet" style="padding-bottom:0;gap:10px"><div class="grab"></div>
    <div class="over" style="padding:0 4px">DINNER · USUAL MEALS</div>
    <div class="card">${[['fiber','bowl','Dal, 2 rotis and curd','445 kcal · 4 times this week'],['protein','egg','Dal makhani and jeera rice','620 kcal · last Sunday'],['carbs','pot','Dal khichdi','380 kcal']].map(([k,i,a,b])=>`<div class="row">${tile(k,i,40)}<div class="grow"><div class="rt">${a}</div><div class="meta">${b}</div></div><span class="ib g" style="width:36px;height:36px">${s('plus','#17171B',16,2.4)}</span></div>`).join('')}</div>
    <div class="cbar" style="margin:4px -2px"><span class="ph" style="color:#17171B">da<i style="display:inline-block;width:2px;height:18px;background:#17171B;vertical-align:-3px"></i></span><span class="ib">${s('cam','#5F6068')}</span><span class="ib" style="background:#17171B">${s('up','#fff',18,2.4)}</span></div>
    <div style="margin:0 -18px">${kb()}</div></div>`);

S('Camera', 'Opens straight to the camera. Tips sit on the frame. Gallery and barcode are one tap away.', `
  <div style="flex:1;background:#2B2A27;position:relative;display:flex;align-items:center;justify-content:center">${statusBar(1)}
    <span class="ib" style="position:absolute;top:56px;left:16px;background:rgba(255,255,255,.9)">${s('x','#17171B',18,2.2)}</span>
    <span class="pill" style="position:absolute;top:62px;left:50%;transform:translateX(-50%);background:rgba(255,255,255,.9)">Dinner</span>
    <div style="position:relative">${plate(270)}<svg width="300" height="300" style="position:absolute;left:-15px;top:-15px"><path d="M2 40V18A16 16 0 0 1 18 2h22M260 2h22a16 16 0 0 1 16 16v22M298 260v22a16 16 0 0 1-16 16h-22M40 298H18A16 16 0 0 1 2 282v-22" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg></div>
    <span class="pill" style="position:absolute;bottom:24px;background:rgba(0,0,0,.45);color:#fff;font-weight:600">Fit the whole plate in the frame</span>
  </div>
  <div style="background:#141414;padding:22px 30px 40px;display:flex;align-items:center;justify-content:space-between">
    <div style="display:flex;flex-direction:column;align-items:center;gap:6px;color:#fff;font-size:12px;font-weight:600"><span class="ib" style="background:#2E2E33">${s('box','#fff')}</span>Gallery</div>
    <div style="width:76px;height:76px;border-radius:38px;border:4px solid #fff;display:flex;align-items:center;justify-content:center"><i style="width:60px;height:60px;border-radius:30px;background:#fff"></i></div>
    <div style="display:flex;flex-direction:column;align-items:center;gap:6px;color:#fff;font-size:12px;font-weight:600"><span class="ib" style="background:#2E2E33">${s('scan','#fff')}</span>Barcode</div>
  </div>`);

S('Check the photo', 'Amounts change in place with − and +. Only one question when unsure. The button says the total.', `
  <div class="photo" style="height:300px;display:flex;align-items:center;justify-content:center;position:relative">${plate(210)}<span class="ib" style="position:absolute;top:56px;left:16px;background:rgba(255,255,255,.9)">${s('x','#17171B',18,2.2)}</span></div>
  <div class="sheet" style="top:270px;gap:12px"><div class="grab"></div>
    <div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="font-size:20px">Dinner · 7:45 PM</h2><span class="meta">${s('edit','#5F6068',14)} Change</span></div>
    <div class="card">${[['Dal tadka','1 bowl','180'],['Jeera rice','1 cup','210'],['Roti','2','240'],['Aloo gobi','½ bowl','120']].map(([n,a,k],i)=>`<div class="row" style="padding-right:8px"><div class="grow"><div class="rt">${n}</div><div class="meta">${k} kcal</div></div><div class="step"><span>−</span><em style="min-width:46px">${a}</em><span>+</span></div></div>`).join('')}</div>
    <div class="card pad" style="background:${F.carbs.tint};box-shadow:none;color:${F.carbs.ink};display:flex;flex-direction:column;gap:10px;padding:14px 16px"><div style="font-size:15px;font-weight:700">Was the roti made with ghee?</div><div style="display:flex;gap:8px"><span class="chip" style="box-shadow:none">Yes, +60</span><span class="chip" style="box-shadow:none">No</span></div></div>
    <div style="flex:1"></div>
    <div style="display:flex;justify-content:space-between;align-items:center"><div><div style="font-size:22px;font-weight:800">750 kcal</div>${macroLine(28,96,24)}</div></div>
    <div class="btn">Log 750 kcal</div></div>`);

S('Logged, with undo', 'No "Are you sure?". It saves at once, shows what changed and offers Undo for a few seconds.', `
  <div class="scroll">${todayTop()}${hero('370','2,100',.82,65,234,57)}
    <div class="sec"><h2>Eaten today</h2><span class="meta">1,730 kcal</span></div>
    <div class="card">${foodRow('train','moon','Dal, rice, 2 rotis, aloo gobi','Dinner · 7:45 PM','750').replace('class="row"','class="row" style="background:#FAFAF7;border-radius:26px 26px 0 0"')}${foodRow('carbs','sun','Poha with peanuts','Breakfast · 8:10 AM','320')}</div>
  </div>
  <div class="toast" style="bottom:150px">${s('check','#fff',20,2.6)}<span style="flex:1">Dinner logged · 370 kcal left</span><span style="padding:8px 12px;font-weight:800;text-decoration:underline;text-underline-offset:3px">Undo</span></div>
  ${capture()}${nav('Today')}`);

S('Saying a meal', 'Words appear as you speak and turn into foods live. Stop when you are done, nothing else.', `
  <div class="scroll" style="opacity:.35">${todayTop()}</div>
  <div class="sheet" style="top:240px;gap:16px"><div class="grab"></div>
    <div style="display:flex;align-items:center;gap:10px"><i style="width:10px;height:10px;border-radius:5px;background:#D47880"></i><span class="nm">Listening…</span><span class="meta" style="margin-left:auto">0:06</span></div>
    <p style="font-size:24px;line-height:32px;font-weight:700;letter-spacing:-.3px">"Two idlis with sambar and a filter coffee <span style="color:var(--t3)">with sugar</span>"</p>
    <div class="card">${[['Idli','2 pieces','116'],['Sambar','1 bowl','130'],['Filter coffee','1 cup, with sugar','90']].map(([a,b,c])=>`<div class="row"><div class="grow"><div class="rt">${a}</div><div class="meta">${b}</div></div><span class="k">${c}</span></div>`).join('')}</div>
    <div style="flex:1"></div>
    <div style="display:flex;justify-content:center;gap:4px;align-items:center;height:40px">${[10,18,30,22,36,16,28,12,24,34,14,20,8].map(h=>`<i style="width:5px;height:${h}px;border-radius:3px;background:#17171B"></i>`).join('')}</div>
    <div style="display:flex;gap:10px"><div class="btn2 lg" style="flex:1">Cancel</div><div class="btn" style="flex:2">Done · 336 kcal</div></div></div>`);

S('Barcode', 'No shutter: it scans when the code is in view. Default serving is the whole pack.', `
  <div style="height:400px;background:#2B2A27;position:relative;display:flex;align-items:center;justify-content:center;overflow:hidden">${statusBar(1)}
    <div style="width:250px;height:150px;border-radius:24px;box-shadow:0 0 0 999px rgba(0,0,0,.35);position:relative"><svg width="250" height="150" style="position:absolute;inset:0"><path d="M2 32V18A16 16 0 0 1 18 2h14M218 2h14a16 16 0 0 1 16 16v14M248 118v14a16 16 0 0 1-16 16h-14M32 148H18A16 16 0 0 1 2 132v-14" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>
      <div style="position:absolute;left:40px;right:40px;top:40px;bottom:40px;display:flex;gap:3px">${[3,1,2,1,3,2,1,1,3,1,2,3,1,2,1,3,1].map(w=>`<i style="width:${w*2}px;background:#EDEDED"></i>`).join('')}</div></div>
    <span class="ib" style="position:absolute;top:56px;left:16px;background:rgba(255,255,255,.9)">${s('x','#17171B',18,2.2)}</span>
    <span class="chip" style="position:absolute;bottom:20px;box-shadow:none">Hold steady, it scans by itself</span></div>
  <div style="flex:1;padding:18px 20px 34px;display:flex;flex-direction:column;gap:14px">
    <div style="display:flex;gap:12px;align-items:center">${tile('carbs','scan',52)}<div><div class="meta">Found · packaged drink</div><div style="font-size:18px;font-weight:800">High protein lassi</div></div></div>
    <div class="seg"><span class="on">1 bottle · 200 ml</span><span>100 ml</span><span>Custom</span></div>
    <div><div style="font-size:28px;font-weight:800">180 kcal</div><div style="margin-top:6px">${macroLine(15,22,3)}</div></div>
    <div style="flex:1"></div><div class="btn">Log as snack</div></div>`);

S('Product not found', 'A dead end becomes a path: type it or snap the label. The barcode is saved for next time.', `
  ${hdrX('Barcode')}
  <div class="scroll in" style="gap:16px">
    <div class="card pad" style="display:flex;flex-direction:column;gap:12px;align-items:flex-start">${tile('grey','scan',52)}<h2 style="font-size:20px">We don't know this product yet</h2><p class="lead">Code 8901 2345 6789. Add it once and it will be found next time, for you and for others.</p></div>
    <div class="card">${row('Snap the nutrition label','We read the numbers for you','',`<span class="ib g">${s('cam','#17171B')}</span>`)}${row('Type what it is','e.g. "chocolate protein bar"','',`<span class="ib g">${s('edit','#17171B')}</span>`)}</div>
    <div style="flex:1"></div><div class="btn2 lg">Scan again</div></div>`);

S('Add by hand', 'Search shows your foods first, then common Indian foods. Recent and favourites need no typing.', `
  ${hdrX('Add to lunch')}
  <div class="scroll in" style="gap:12px">
    <div class="cbar" style="box-shadow:var(--shadow)">${s('search','#5F6068')}<span class="ph" style="margin-left:10px;color:#17171B">paneer</span><span class="ib">${s('x','#5F6068',16)}</span></div>
    <div class="seg"><span class="on">All</span><span>Mine</span><span>Favourites</span></div>
    <div class="over" style="padding:4px 4px 0">YOURS</div>
    <div class="card">${[['Paneer bhurji','1 bowl · 290 kcal','protein','egg',1],['Palak paneer','1 bowl · 320 kcal','fiber','leaf',0]].map(([a,b,k,i,on])=>`<div class="row">${tile(k,i,40)}<div class="grow"><div class="rt">${a}</div><div class="meta">${b}</div></div>${on?`<span class="ib" style="width:36px;height:36px;background:#17171B">${s('check','#fff',16,2.8)}</span>`:`<span class="ib g" style="width:36px;height:36px">${s('plus','#17171B',16,2.4)}</span>`}</div>`).join('')}</div>
    <div class="over" style="padding:4px 4px 0">COMMON FOODS</div>
    <div class="card">${[['Paneer, raw','100 g · 265 kcal'],['Paneer tikka','6 pieces · 320 kcal',1],['Kadai paneer','1 bowl · 340 kcal'],['Paneer paratha','1 piece · 290 kcal']].map(([a,b,on])=>`<div class="row"><div class="grow"><div class="rt">${a}</div><div class="meta">${b}</div></div>${on?`<span class="ib" style="width:36px;height:36px;background:#17171B">${s('check','#fff',16,2.8)}</span>`:`<span class="ib g" style="width:36px;height:36px">${s('plus','#17171B',16,2.4)}</span>`}</div>`).join('')}</div>
  </div><div class="foot" style="padding-top:8px"><div class="btn">Add 2 foods · 610 kcal</div></div>`);

S('A logged meal', 'Opens from any meal. Photo, totals, then foods. Change, repeat or delete are all here.', `
  <div class="photo" style="height:240px;display:flex;align-items:center;justify-content:center;position:relative">${plate(180)}<span class="ib" style="position:absolute;top:56px;left:16px;background:rgba(255,255,255,.9)">${s('back','#17171B',20,2.2)}</span><span class="ib" style="position:absolute;top:56px;right:16px;background:rgba(255,255,255,.9)">${s('more','#17171B',22,3)}</span></div>
  <div class="scroll" style="padding-top:18px;gap:12px">
    <div><div class="meta">Dinner · Thursday, 7:45 PM</div><h1 style="font-size:26px;line-height:32px">750 kcal</h1></div>
    <div class="macros">${macro('Protein','protein',28,110)}${macro('Carbs','carbs',96,240)}${macro('Fat','fat',24,70)}</div>
    <div class="card">${[['Dal tadka','1 bowl','180'],['Jeera rice','1 cup','210'],['Roti','2 pieces','240'],['Aloo gobi','½ bowl','120']].map(([a,b,c])=>`<div class="row"><div class="grow"><div class="rt">${a}</div><div class="meta">${b}</div></div><span class="k">${c}</span>${s('chev','#75767E',16)}</div>`).join('')}</div>
    <div style="display:flex;gap:8px"><div class="btn2" style="flex:1">${s('edit','#17171B',16)}Fix</div><div class="btn2" style="flex:1">${s('repeat','#17171B',16)}Log again</div><div class="btn2" style="flex:1">${s('chart','#17171B',16)}Nutrients</div></div>
  </div>`);

S('Fix a meal', 'Corrections in plain words. Before and after are shown, nothing changes until you accept.', `
  ${hdrX('Fix dinner')}
  <div class="scroll in" style="gap:14px">
    <p class="lead">Tell us what's different. We'll update the foods.</p>
    <div class="chips">${['Bigger portion','Smaller portion','Made with ghee','Wrong food','Add something'].map((c,i)=>`<span class="chip ${i===2?'on':''}">${c}</span>`).join('')}</div>
    <div class="card pad" style="font-size:16px;font-weight:500;min-height:70px">The rotis had ghee and rice was more like 1½ cups<i style="display:inline-block;width:2px;height:18px;background:#17171B;vertical-align:-3px"></i></div>
    <div class="card">${[['Roti','2 pieces','240','300'],['Jeera rice','1 cup → 1½ cups','210','315']].map(([a,b,o,n])=>`<div class="row"><div class="grow"><div class="rt">${a}</div><div class="meta">${b}</div></div><span class="meta" style="text-decoration:line-through">${o}</span><span class="k">${n}</span></div>`).join('')}</div>
    <div style="display:flex;justify-content:space-between;align-items:baseline;padding:0 4px"><span class="nm">New total</span><span style="font-size:20px;font-weight:800">750 → 915 kcal</span></div>
    <div style="flex:1"></div><div class="btn">Update dinner</div><div class="tlink">Keep it as it was</div></div>`);

S('Meal nutrients', 'Everything in one list, each against your daily target, with plain names first.', `
  ${hdr('Dinner nutrients')}
  <div class="scroll in" style="gap:12px">
    <div class="card pad" style="display:flex;justify-content:space-between;align-items:center"><div><div class="meta">This meal</div><div style="font-size:26px;font-weight:800">750 kcal</div></div><div class="meta" style="text-align:right">36% of your day</div></div>
    ${[['Main',[['Protein','28 g','25%','protein'],['Carbs','96 g','40%','carbs'],['Fat','24 g','34%','fat'],['Fibre','14 g','47%','fiber']]],['Watch',[['Sugar','6 g','12%','grey'],['Salt','1.8 g','36%','grey'],['Saturated fat','9 g','45%','grey']]],['Vitamins and minerals',[['Iron','6 mg','33%','grey'],['Calcium','180 mg','18%','grey']]]].map(([h,rs])=>`<div class="over" style="padding:4px 4px 0">${h.toUpperCase()}</div><div class="card">${rs.map(([a,b,c,k])=>`<div class="row" style="min-height:52px;flex-wrap:wrap;gap:6px 12px"><div class="grow rt" style="display:flex;align-items:center;gap:8px">${dot(k)}${a}</div><span class="k" style="font-size:15px">${b}</span><span class="meta" style="width:42px;text-align:right">${c}</span><div class="bar g" style="flex-basis:100%;margin:0"><i style="width:${c};background:${F[k].data}"></i></div></div>`).join('')}</div>`).join('')}
  </div>`);

S('One food', 'Portion in the units people use (bowl, piece, cup) with grams as a second option.', `
  ${hdr('Jeera rice')}
  <div class="scroll in" style="gap:14px">
    <div style="display:flex;gap:14px;align-items:center">${tile('carbs','bowl',60)}<div><div class="meta">In dinner · from photo</div><div style="font-size:24px;font-weight:800">210 kcal</div></div></div>
    <div class="card pad" style="display:flex;flex-direction:column;gap:14px"><div style="display:flex;justify-content:space-between;align-items:center"><span class="nm">Amount</span><div class="step"><span>−</span><em style="min-width:50px">1</em><span>+</span></div></div><div class="seg"><span class="on">Cup</span><span>Bowl</span><span>Grams</span></div><p class="meta">1 cup is about 160 g cooked rice</p></div>
    <div class="macros">${[['Protein','protein','4 g'],['Carbs','carbs','44 g'],['Fat','fat','3 g']].map(([n,k,v])=>`<div class="m" style="background:${F[k].tint};color:${F[k].ink}"><div class="l">${n}</div><div class="v">${v}</div></div>`).join('')}</div>
    <div class="card">${row('Swap for brown rice','−20 kcal, +2 g fibre')}${row('All nutrients','Fibre, salt, vitamins')}</div>
    <div style="flex:1"></div><div class="btn">Save</div><div class="tlink" style="color:var(--t2)">Remove from dinner</div></div>`);

S('Calories', 'The week first, because one day says little. Only the day that matters is ink, with its number.', `
  ${hdr('Calories')}
  <div class="scroll in" style="gap:14px">
    <div class="seg"><span class="on">Week</span><span>Month</span><span>3 months</span></div>
    <div class="card pad"><div class="meta">Average this week</div><div style="display:flex;align-items:baseline;gap:8px"><span style="font-size:32px;font-weight:800">1,980</span><span class="meta">kcal · target 2,100</span></div><div style="margin-top:16px">${bars([1900,2050,2310,1980,1730,0,0],2600,2)}</div><p class="meta" style="margin-top:10px">Wednesday was 210 over. The week is still on track.</p></div>
    <div class="sec"><h2>Today by meal</h2></div>
    <div class="card">${[['carbs','sun','Breakfast','320'],['fiber','bowl','Lunch','445'],['protein','apple','Snack','215'],['train','moon','Dinner','750']].map(([k,i,a,c])=>`<div class="row">${tile(k,i,40)}<div class="grow rt">${a}</div><div style="width:90px" class="bar g"><i style="width:${Math.round(c/750*100)}%;background:#9A9BA2"></i></div><span class="k" style="width:44px;text-align:right">${c}</span></div>`).join('')}</div>
  </div>`);

S('Protein', 'Where your protein comes from, and one easy idea to close today\'s gap.', `
  ${hdr('Protein')}
  <div class="scroll in" style="gap:14px">
    <div class="card pad" style="background:${F.protein.tint};box-shadow:none;color:${F.protein.ink}"><div style="font-size:13px;font-weight:700">Today</div><div style="display:flex;align-items:baseline;gap:8px"><span style="font-size:36px;font-weight:800">65 g</span><span style="font-weight:600">of 110 g</span></div><div class="bar" style="height:8px"><i style="width:59%;background:${F.protein.data}"></i></div><p style="font-size:14px;font-weight:600;margin-top:10px">45 g to go. A bowl of curd and a paneer roll would do it.</p></div>
    <div class="sec"><h2>Top sources this week</h2></div>
    <div class="card">${[['Dal','22 g a day','fiber','bowl'],['Paneer','18 g a day','protein','egg'],['Curd','9 g a day','water','drop'],['Eggs','6 g a day','carbs','egg']].map(([a,b,k,i])=>row(a,b,'',tile(k,i,40))).join('')}</div>
    <div class="card pad"><div class="meta">This week</div><div style="margin-top:10px">${bars([96,104,88,112,65,0,0],130,3,90)}</div></div>
  </div>`);

S('Nutrients', 'Each nutrient gets a plain status in words. The ones that need attention are ink; the rest stay quiet. No red, no green.', `
  ${hdr('Nutrients')}
  <div class="scroll in" style="gap:12px">
    <div class="seg"><span class="on">Today</span><span>7-day average</span></div>
    ${[['Fibre','21 of 30 g','A little low','fiber',70,1],['Sugar','28 of 50 g','Fine','grey',56],['Salt','4.1 of 5 g','Close to limit','grey',82,1],['Saturated fat','14 of 22 g','Fine','grey',64],['Iron','11 of 18 mg','Low this week','grey',61,1],['Calcium','640 of 1,000 mg','Fine','grey',64]].map(([a,b,c,k,w,att])=>`<div class="card" style="padding:14px 16px"><div style="display:flex;justify-content:space-between;align-items:baseline"><span class="nm">${a}</span><span class="pill" style="background:${att?'#17171B':'#EEEEEA'};color:${att?'#fff':'#5F6068'};padding:4px 9px;font-size:12px">${c}</span></div><div class="bar g" style="height:6px"><i style="width:${w}%;background:${att&&k==='grey'?'#17171B':F[k].data}"></i></div><div class="meta" style="margin-top:6px">${b}</div></div>`).join('')}
  </div>`);

S('Coach', 'Answers use your own data, are short, and end in one action you can take right now.', `
  ${hdr('Coach')}
  <div class="scroll in" style="gap:12px;justify-content:flex-end">
    <div style="align-self:flex-end;max-width:80%;background:#17171B;color:#fff;border-radius:22px 22px 6px 22px;padding:12px 16px;font-size:15px;font-weight:500;line-height:21px">I'm out tonight, what should I eat?</div>
    <div class="card" style="max-width:92%;padding:14px 16px;font-size:15px;line-height:22px;font-weight:500;border-radius:22px 22px 22px 6px">You have <b>1,120 kcal</b> and <b>73 g protein</b> left. At a North Indian place, try:<div style="display:flex;flex-direction:column;gap:6px;margin:10px 0">${['Tandoori chicken or paneer tikka','1 roti, skip the naan','Dal instead of a creamy curry'].map(x=>`<div style="display:flex;gap:8px;align-items:center">${s('check','#17171B',16,2.6)}${x}</div>`).join('')}</div>That's about 700 kcal and 50 g protein.</div>
    <div style="display:flex;gap:8px"><span class="chip">Plan this as dinner</span><span class="chip">What about drinks?</span></div>
  </div>
  <div class="capture" style="padding-bottom:34px">${'<div class="cbar"><span class="ph">Ask anything</span><span class="ib">'+s('mic','#5F6068')+'</span><span class="ib" style="background:#17171B">'+s('up','#fff',18,2.4)+'</span></div>'}</div>`);

S('Weekly report', 'A headline you would say out loud, three facts, one suggestion, and the target change explained.', `
  ${hdr('Week 3')}
  <div class="scroll in">
    <p class="over">15 TO 21 DECEMBER</p>
    <h1 class="q">A steady week,<br>down 0.4 kg</h1>
    <div class="card pad" style="display:flex;flex-direction:column;gap:12px">${[['fiber','check','On target 5 of 7 days','Your best week so far'],['protein','heart','Protein averaged 96 g','14 g short of 110 g'],['train','dumb','3 workouts, 2 h 10 min','One more than last week']].map(([k,i,a,b])=>`<div style="display:flex;gap:12px;align-items:center">${tile(k,i,40)}<div><div style="font-size:15px;font-weight:700">${a}</div><div class="meta">${b}</div></div></div>`).join('')}</div>
    <div class="card pad" style="background:${F.protein.tint};box-shadow:none;color:${F.protein.ink};display:flex;flex-direction:column;gap:10px"><div class="over" style="color:${F.protein.ink}">ONE THING FOR THIS WEEK</div><div style="font-size:18px;line-height:25px;font-weight:800">A protein snack around 4 PM</div><div style="font-size:14px;font-weight:500">Curd with nuts, or a boiled egg.</div><div style="display:flex;gap:8px"><span class="btn sm" style="height:40px">Add to my plan</span><span class="chip" style="box-shadow:none">Not this week</span></div></div>
    <div class="card pad"><div style="display:flex;justify-content:space-between"><h2 style="font-size:15px">Target this week</h2><span style="font-size:18px;font-weight:800">2,080</span></div><p class="meta" style="margin-top:6px;line-height:19px">20 less, because weight is dropping a little slower than planned.</p></div>
  </div>`);

S('Progress', 'Trend line, not daily noise. Your journey shows you now and you at the goal, the same character.', `
  ${hdr('Progress')}
  <div class="scroll in" style="gap:14px">
    <div class="card pad"><div style="display:flex;justify-content:space-between;align-items:flex-start"><div><div class="meta">Weight trend</div><div style="font-size:32px;font-weight:800">77.0 <span class="meta" style="font-size:15px">kg</span></div></div><span class="pill" style="background:${F.fiber.tint};color:${F.fiber.ink}">−3.4 kg since 1 Dec</span></div><div style="margin-top:14px">${line([80.4,80.1,79.9,79.4,79.5,78.9,78.6,78.4,78.1,77.9,77.6,77.4,77.0],310,110,68)}</div><div style="display:flex;justify-content:space-between" class="meta"><span>1 Dec</span><span>Goal 68 kg ┄</span><span>Today</span></div></div>
    <div class="card pad" style="padding-bottom:14px"><div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="font-size:15px">Your journey</h2><span class="meta">27% there · about 15 weeks to go</span></div><div style="display:flex;align-items:flex-end;justify-content:space-between;height:120px;margin-top:6px;position:relative">${tw('female_average_never',120)}<div style="flex:1;padding:0 10px 22px"><div class="bar g" style="height:8px"><i style="width:27%;background:#17171B"></i></div><div style="display:flex;justify-content:space-between;margin-top:6px" class="meta"><span>80.4</span><span>68 kg</span></div></div>${tw('female_fit_beginner',120,'opacity:.45')}</div></div>
    <div class="card">${row('Waist','86 → 83 cm','')}${row('Progress photos','4 photos · last 2 weeks ago','')}${row('Weekly reports','3 reports','')}</div>
    <div class="btn">Log today's weight</div>
  </div>`);

S('Log weight', 'A sheet with yesterday\'s number already filled in, so most days it is one tap on "Save".', `
  <div class="scroll" style="opacity:.35">${todayTop()}</div>
  <div class="sheet" style="padding-bottom:0"><div class="grab"></div>
    <div style="display:flex;justify-content:space-between;align-items:center"><h2 style="font-size:20px">Today's weight</h2><span class="meta">Thu, 7:10 AM</span></div>
    <div style="display:flex;align-items:center;justify-content:center;gap:20px"><span class="ib g" style="width:52px;height:52px;border-radius:26px">${s('minus','#17171B',22,2.4)}</span><div style="display:flex;align-items:baseline;gap:6px"><span class="big" style="font-size:64px;line-height:66px">77.0</span><span class="meta" style="font-size:17px">kg</span></div><span class="ib g" style="width:52px;height:52px;border-radius:26px">${s('plus','#17171B',22,2.4)}</span></div>
    <p class="meta" style="text-align:center">−0.2 from yesterday. Daily ups and downs are normal; the trend is what counts.</p>
    <div class="btn">Save</div>
    <div style="margin:0 -18px">${numpad()}</div></div>`);
