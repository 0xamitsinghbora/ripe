const setup = (n, title, lead, body, btn='Continue') => `${obTop(n,4,`${n} of 4`)}<div class="scroll" style="padding-top:22px;gap:12px"><h1 class="q">${title}</h1>${lead?`<p class="lead" style="margin-bottom:4px">${lead}</p>`:''}${body}</div><div class="foot"><div class="btn">${btn}</div></div>`;
const label = t => `<div class="meta" style="margin:6px 0 -2px;font-weight:700">${t}</div>`;
const planRow = (k,i,slot,n,kc,done) => `<div class="row" style="padding-right:6px">${tile(k,i)}<div class="grow"><div class="meta">${slot} · ${kc} kcal</div><div class="rt" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;${done?'color:var(--t2)':''}">${n}</div></div>${done?`<span class="ib">${s('check','#17171B',18,2.6)}</span>`:`<span class="ib">${s('swap','#5F6068',18)}</span>`}</div>`;
const days = on => `<div class="days">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d,i) => `<div class="day ${i===on?'on':''}"><small>${d}</small><b>${15+i}</b></div>`).join('')}</div>`;

S('Food, before a plan', 'An empty tab that sells the plan in one line and shows what you will get. One button.', `
  <div class="scroll">
    <h1>Food</h1>
    <div class="card pad" style="display:flex;flex-direction:column;gap:14px">
      <div style="display:flex;gap:6px">${['carbs','fiber','protein','train'].map((k,i)=>tile(k,['sun','bowl','apple','moon'][i],44)).join('')}</div>
      <h2 style="font-size:22px;line-height:28px">A week of meals that hit 2,100 kcal, from food you already like</h2>
      <p class="lead">Takes a minute. You can swap any meal.</p>
      <div class="btn">Make my plan</div></div>
    <div class="sec"><h2>Or just log what you eat</h2></div>
    <div class="card">${row('Your usual meals','Dal, rotis and curd · Poha · 4 more','',tile('fiber','repeat',40))}${row('Recipes you saved','2 recipes','',tile('carbs','book',40))}</div>
  </div>${capture()}${nav('Food')}`);

S('Plan setup: meals', 'Patterns described by what they include, including a fasting option, not abstract numbers.', setup(1,'How do you like to eat?','We plan around your day.',`
  ${opt('3 meals','Breakfast, lunch and dinner',false)}
  ${opt('3 meals and a snack','Plus an evening snack',true)}
  ${opt('5 small meals','Two snacks between meals',false)}
  ${opt('Fasting','Sehri before dawn, iftar at sunset',false)}
  ${label('Breakfast around')}<div class="seg"><span>7 AM</span><span class="on">8 AM</span><span>9 AM</span><span>Skip</span></div>`));

S('Plan setup: food', 'Diet in one tap, with meat days and dislikes as chips. Already filled in from onboarding.', setup(2,'What do you eat?','',`
  <div class="seg"><span>Veg</span><span class="on">Egg</span><span>Non-veg</span><span>Vegan</span></div>
  ${label('Cuisine')}<div class="chips">${['North Indian','South Indian','Gujarati','Bengali','Continental'].map((c,i)=>`<span class="chip ${i<2?'on':''}">${c}</span>`).join('')}</div>
  ${label('Never give me')}<div class="chips">${['Karela','Mushroom','Baingan','Oats','+ Add'].map((c,i)=>`<span class="chip ${i<2?'on':''}">${i<2?s('x','#fff',14,2.6):''}${c}</span>`).join('')}</div>
  ${label('Eggs on')}<div class="chips">${['M','T','W','T','F','S','S'].map((c,i)=>`<span class="chip ${[0,2,4,5].includes(i)?'on':''}" style="width:40px;justify-content:center;padding:0">${c}</span>`).join('')}</div>`));

S('Plan setup: kitchen', 'Real-life limits make plans people can follow: time, appliances, how many you cook for.', setup(3,'Your kitchen','',`
  ${label('Cooking time on weekdays')}<div class="seg"><span>15 min</span><span class="on">30 min</span><span>45 min+</span></div>
  ${label('You have')}<div class="chips">${['Pressure cooker','Tawa','Mixer','Microwave','Air fryer','Oven'].map((c,i)=>`<span class="chip ${i<3?'on':''}">${c}</span>`).join('')}</div>
  ${label('Cooking for')}<div class="card pad" style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px"><span class="nm">2 people</span><div class="step"><span>−</span><em>2</em><span>+</span></div></div>
  ${label('Already in your kitchen')}<div class="chips">${['Rice','Atta','Toor dal','Onions','+ Add'].map((c,i)=>`<span class="chip ${i<4?'on':''}">${c}</span>`).join('')}</div>`));

S('Plan setup: budget', 'Optional, and says so. Local prices keep the plan affordable.', setup(4,'A food budget?','Optional. We\'ll favour cheaper protein when it matters.',`
  <div class="seg"><span class="on">No limit</span><span>Weekly budget</span></div>
  <div class="card">${[['Milk','₹ 64 / L'],['Eggs','₹ 84 / dozen'],['Paneer','₹ 420 / kg'],['Chicken','₹ 260 / kg']].map(([a,b])=>`<div class="row"><div class="grow rt">${a}</div><span class="meta" style="font-size:14px">${b}</span>${s('edit','#75767E',16)}</div>`).join('')}</div>
  <p class="meta" style="padding:0 4px;line-height:19px">Typical prices near you. Change any that are off.</p>`,'Make my plan'));

S('Making the plan', 'Visible steps and an honest estimate. You can leave; a notification brings you back.', `
  <div class="scroll" style="padding-top:120px;align-items:center;text-align:center;gap:18px">
    ${ring(.6,120,10,'60%','')}
    <h1 class="q">Making your week</h1>
    <div class="card pad" style="width:100%;display:flex;flex-direction:column;gap:14px;text-align:left">${[['Matched 2,100 kcal a day',2],['Picked 28 meals you will like',2],['Lined up eggs on 4 days',2],['Building one shopping list',1],['Planning Sunday prep',0]].map(([a,d])=>`<div style="display:flex;align-items:center;gap:12px;font-size:15px;font-weight:600;color:${d?'var(--ink)':'var(--t2)'}">${d===2?checkDot(1):d===1?spinner(22):checkDot(0)}${a}</div>`).join('')}</div>
    <p class="meta">About 20 seconds. You can leave this screen.</p>
  </div>`);

S('Food', 'Today\'s plan with a swap on every meal. Shopping and prep are one tap, not buried.', `
  <div class="scroll">
    <div class="top"><h1>Food</h1><span class="ib f">${s('chart','#17171B',20)}</span></div>
    ${days(3)}
    <div class="sec"><h2>Thursday · 2,090 kcal</h2><span class="meta">Protein 112 g</span></div>
    <div class="card">${planRow('carbs','sun','Breakfast','Poha with peanuts','320',1)}${planRow('fiber','bowl','Lunch','Dal, 2 rotis and curd','445',1)}${planRow('protein','apple','Snack','Roasted chana and chai','210')}${planRow('train','moon','Dinner','Paneer bhurji and rotis','610')}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      <div class="card pad" style="padding:14px">${tile('fiber','cart',40)}<div class="nm" style="margin-top:10px">Shopping list</div><div class="meta">14 items left</div></div>
      <div class="card pad" style="padding:14px">${tile('water','clock',40)}<div class="nm" style="margin-top:10px">Prep tonight</div><div class="meta">Soak chana, 2 min</div></div></div>
  </div>${capture()}${nav('Food')}`);

S('Swap a meal', 'Swaps keep the same calories and protein, so the day still adds up. Reasons are given.', `
  <div class="scroll" style="opacity:.35"><h1>Food</h1>${days(3)}</div>
  <div class="sheet" style="top:170px"><div class="grab"></div>
    <div><div class="meta">Dinner · 610 kcal · 32 g protein</div><h2 style="font-size:20px">Swap paneer bhurji for</h2></div>
    <div class="chips">${['Quicker','Cheaper','More protein','No cooking'].map((c,i)=>`<span class="chip ${i===0?'on':''}">${c}</span>`).join('')}</div>
    <div class="card">${[['Egg bhurji and 2 rotis','590 kcal · 30 g protein','15 min','protein','egg'],['Chana masala and rice','620 kcal · 24 g protein','Uses soaked chana','carbs','pot'],['Moong dal chilla, curd','560 kcal · 34 g protein','20 min','fiber','leaf'],['Soya chunk pulao','600 kcal · 36 g protein','25 min','train','bowl']].map(([a,b,c,k,i])=>`<div class="row">${tile(k,i,40)}<div class="grow"><div class="rt">${a}</div><div class="meta">${b} · ${c}</div></div></div>`).join('')}</div>
    <div class="cbar" style="box-shadow:var(--shadow)"><span class="ph">Or type what you fancy</span><span class="ib" style="background:#17171B">${s('up','#fff',18,2.4)}</span></div>
  </div>`);

S('Recipe', 'Time, servings and macros up top. Servings scale ingredients. "Start cooking" goes step by step.', `
  <div class="photo" style="height:220px;display:flex;align-items:center;justify-content:center;position:relative">${plate(170)}<span class="ib" style="position:absolute;top:56px;left:16px;background:rgba(255,255,255,.9)">${s('back','#17171B',20,2.2)}</span><span class="ib" style="position:absolute;top:56px;right:16px;background:rgba(255,255,255,.9)">${s('heart','#17171B',20)}</span></div>
  <div class="scroll" style="padding-top:16px;gap:12px">
    <h1 style="font-size:26px;line-height:32px">Paneer bhurji</h1>
    <div style="display:flex;gap:14px" class="meta"><span>${s('clock','#5F6068',14)} 20 min</span><span>610 kcal</span><span>32 g protein</span></div>
    <div class="card pad" style="padding:12px 14px;display:flex;justify-content:space-between;align-items:center"><span class="nm">Servings</span><div class="step"><span>−</span><em>2</em><span>+</span></div></div>
    <div class="card">${[['Paneer','200 g',1],['Onion','1 medium',1],['Tomato','2 small',0],['Green chilli','1',1],['Oil or ghee','2 tsp',1]].map(([a,b,h])=>`<div class="row" style="min-height:48px">${checkDot(0,20)}<div class="grow rt" style="font-size:15px">${a}</div><span class="meta" style="font-size:14px">${b}</span>${h?'':`<span class="pill" style="background:#EEEEEA;color:#5F6068;padding:3px 8px;font-size:11px">Buy</span>`}</div>`).join('')}</div>
  </div><div class="foot" style="padding-top:8px"><div class="btn">${s('play','#fff',16)}Start cooking</div></div>`);

S('Cooking, step by step', 'Huge text you can read from the counter, timers inside steps, screen stays on.', `
  ${hdrX('Step 3 of 6', `<span class="ib f">${s('list','#17171B',18)}</span>`)}
  <div style="padding:0 20px">${prog(3,6)}</div>
  <div class="scroll in" style="padding-top:30px;gap:24px">
    <p style="font-size:30px;line-height:40px;font-weight:700;letter-spacing:-.4px">Add the crumbled paneer and cook on low for <u style="text-underline-offset:6px">3 minutes</u>, stirring gently.</p>
    <div class="card pad" style="display:flex;align-items:center;gap:14px">${ring(.35,64,6,'','')}<div style="flex:1"><div style="font-size:28px;font-weight:800" class="num">1:57</div><div class="meta">Timer running</div></div><span class="btn2">${s('pause','#17171B',16)}Pause</span></div>
    <p class="meta">${s('bulb','#5F6068',14)} Keep it soft. Over-cooked paneer turns rubbery.</p>
  </div>
  <div class="foot" style="flex-direction:row"><div class="btn2 lg" style="flex:1">Back</div><div class="btn" style="flex:2">Next step</div></div>`);

S('Craving something', 'Name a craving and get a version that fits today, with the trade-off spelled out.', `
  ${hdr('Craving')}
  <div class="scroll in" style="gap:14px">
    <div class="cbar" style="box-shadow:var(--shadow)"><span class="ph" style="color:#17171B">Butter chicken</span><span class="ib" style="background:#17171B">${s('up','#fff',18,2.4)}</span></div>
    <div class="card pad" style="display:flex;flex-direction:column;gap:12px">
      <div class="over">FITS YOUR DINNER</div><h2 style="font-size:20px">Lighter butter chicken</h2>
      <div class="macros">${[['kcal','grey','540'],['Protein','protein','42 g'],['Fat','fat','18 g']].map(([n,k,v])=>`<div class="m" style="background:${F[k].tint};color:${F[k].ink}"><div class="l">${n}</div><div class="v">${v}</div></div>`).join('')}</div>
      <p class="lead" style="font-size:14px">Curd instead of cream, 1 tsp butter. Tastes close; 380 kcal less than a restaurant plate.</p>
      <div style="display:flex;gap:8px"><span class="btn sm" style="flex:1">Swap into dinner</span><span class="btn2">See recipe</span></div></div>
    <div class="card">${row('Or have the real thing','720 kcal. We\'ll trim tomorrow by 150.','',tile('carbs','star',40))}</div>
    <div class="sec"><h2>Have a recipe already?</h2></div>
    <div class="card">${row('Paste a link or caption','From Instagram, YouTube or a blog','',tile('grey','share',40))}</div>
  </div>`);

S('Import a recipe', 'Reads a pasted link, shows the ingredients to confirm, then works out the numbers.', `
  ${hdrX('Import recipe')}
  <div class="scroll in" style="gap:14px">
    <div class="card pad" style="padding:12px 14px;display:flex;gap:10px;align-items:center">${s('share','#5F6068',18)}<span class="meta" style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14px">instagram.com/reel/rajma-chawal…</span>${s('check','#17171B',18,2.6)}</div>
    <div><div class="over">FOUND</div><h2 style="font-size:20px;margin-top:4px">Punjabi rajma, 4 servings</h2></div>
    <p class="lead" style="font-size:14px">Check the amounts; captions are often vague.</p>
    <div class="card">${[['Rajma, dry','1 cup',''],['Onion','2 large',''],['Ghee','"some"','2 tbsp?'],['Tomato puree','1 cup',''],['Rice, cooked','4 cups','']].map(([a,b,q])=>`<div class="row" style="min-height:50px"><div class="grow rt" style="font-size:15px">${a}</div>${q?`<span class="pill" style="background:#17171B;color:#fff;padding:4px 9px;font-size:12px">${q}</span>`:''}<span class="meta" style="font-size:14px">${b}</span></div>`).join('')}</div>
    <div style="display:flex;justify-content:space-between;align-items:baseline;padding:0 4px"><span class="nm">Per serving</span><span style="font-size:18px;font-weight:800">560 kcal · 19 g protein</span></div>
  </div><div class="foot" style="padding-top:8px"><div class="btn">Save recipe</div></div>`);

S('Prep ahead', 'A Sunday timeline that runs things in parallel, so an hour of prep covers the week.', `
  ${hdr('Sunday prep')}
  <div class="scroll in" style="gap:14px">
    <div class="card pad" style="display:flex;justify-content:space-between;align-items:center"><div><div class="meta">Total</div><div style="font-size:26px;font-weight:800">1 h 10 min</div></div><div class="meta" style="text-align:right">Saves about<br><b style="color:#17171B">3 hours</b> this week</div></div>
    <div style="display:flex;flex-direction:column">${[['Saturday night','Soak rajma and chana','2 min',2],['0:00','Pressure cook rajma and chana together','25 min',2],['0:05','Chop onions, tomatoes for 3 days','15 min',1],['0:25','Make green chutney','10 min',0],['0:40','Set curd for the week','5 min',0],['0:50','Portion lunch boxes','20 min',0]].map(([t,a,d,st],i,arr)=>`<div style="display:flex;gap:14px"><div style="display:flex;flex-direction:column;align-items:center">${st===2?checkDot(1):st===1?spinner(22):checkDot(0)}${i<arr.length-1?'<i style="width:2px;flex:1;background:#DCDCD8;margin:4px 0"></i>':''}</div><div style="padding-bottom:16px;flex:1"><div class="meta">${t} · ${d}</div><div class="rt" style="font-size:15px;${st===2?'color:var(--t2)':''}">${a}</div></div></div>`).join('')}</div>
  </div>`);

S('Shopping list', 'Grouped by shop aisle, with amounts for the whole week. Ticked items sink to the bottom.', `
  ${hdr('Shopping list', `<span class="ib f">${s('share','#17171B',18)}</span>`)}
  <div class="scroll in" style="gap:12px">
    <div style="display:flex;justify-content:space-between" class="meta"><span>15 to 21 Dec · 2 people</span><span>14 of 22 left</span></div>
    ${[['Vegetables',[['Spinach','2 bunches'],['Tomatoes','1.5 kg'],['Onions','2 kg']]],['Protein',[['Paneer','600 g'],['Eggs','12'],['Curd','2 L']]],['Grains and breads',[['Brown rice','1 kg']]]].map(([h,rs])=>`<div class="over" style="padding:2px 4px 0">${h.toUpperCase()}</div><div class="card">${rs.map(([a,b])=>`<div class="row" style="min-height:52px">${checkDot(0,22)}<div class="grow rt" style="font-size:15px">${a}</div><span class="meta" style="font-size:14px">${b}</span></div>`).join('')}</div>`).join('')}
    <div class="card">${[['Atta','5 kg'],['Toor dal','1 kg']].map(([a,b])=>`<div class="row" style="min-height:48px">${checkDot(1,22)}<div class="grow rt" style="font-size:15px;color:var(--t3);text-decoration:line-through">${a}</div><span class="meta">${b}</span></div>`).join('')}</div>
  </div>`);

S('Plan nutrition', 'The week\'s numbers at a glance, and why weekends are higher, in one plain sentence.', `
  ${hdr('This week\'s plan')}
  <div class="scroll in" style="gap:14px">
    <div class="card pad"><div class="meta">Planned per day</div><div style="margin-top:14px">${bars([1950,1950,1950,1950,1950,2700,2100],2800,5)}</div><p class="meta" style="margin-top:10px;line-height:19px">150 less on weekdays so Saturday can have 750 more, for your dinner out. Weekly total stays the same.</p></div>
    <div class="macros">${[['Protein','protein','112 g'],['Carbs','carbs','236 g'],['Fat','fat','68 g']].map(([n,k,v])=>`<div class="m" style="background:${F[k].tint};color:${F[k].ink}"><div class="l">${n} a day</div><div class="v">${v}</div></div>`).join('')}</div>
    <div class="card">${row('Weekend banking','On · Saturday',tog(1))}${row('Fibre','29 g a day · good','')}${row('Cost','About ₹ 2,450 for the week','')}</div>
  </div>`);
