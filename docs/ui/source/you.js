S('You', 'Targets and weight are content at the top. Every setting shows its value. Rare items one level down.', `
  <div class="scroll" style="gap:12px">
    <div style="display:flex;align-items:center;gap:14px">${avatar('female_average_never',56)}<div><h1 style="font-size:26px;line-height:32px">You</h1><div class="meta">Losing 0.5 kg a week · day 18</div></div></div>
    <div class="card pad"><div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="font-size:15px">Daily targets</h2><span class="link">Change</span></div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px">${[['2,100','kcal',null],['110 g','protein','protein'],['240 g','carbs','carbs'],['70 g','fat','fat']].map(([v,l,k])=>`<div><div style="font-size:18px;font-weight:800">${v}</div><div style="font-size:12px;font-weight:600;color:${k?F[k].ink:'var(--t2)'};display:flex;align-items:center;gap:5px">${k?dot(k,7):''}${l}</div></div>`).join('')}</div></div>
    <div class="card">${row('Goal','68 kg by April · steady pace')}${row('Body','77.0 kg · waist 83 cm')}</div>
    <div class="card">${vrow('Reminders','3 on')}${vrow('Health Connect','Connected')}${vrow('Household','2 people')}${vrow('Units','kg · cm')}${vrow('Appearance','Match phone')}</div>
    <div class="card">${row('Ripe Pro','Batch prep, unlimited photo logs','',tile('carbs','star',40))}${row('Account, data and help','','')}</div>
  </div>${capture()}${nav('You')}`);

S('Daily targets', 'Shows how the numbers were made and lets you nudge them, with a reset to the suggested values.', `
  ${hdr('Daily targets')}
  <div class="scroll in" style="gap:12px">
    <div class="card pad" style="display:flex;justify-content:space-between;align-items:center"><div><div class="meta">Calories</div><div style="font-size:30px;font-weight:800">2,100</div></div><div class="step"><span>−</span><em style="min-width:46px">50</em><span>+</span></div></div>
    <div class="card">${[['Protein','protein','110 g','1.4 g per kg of your weight'],['Carbs','carbs','240 g','What is left after protein and fat'],['Fat','fat','70 g','30% of calories']].map(([n,k,v,w])=>`<div class="row"><div class="grow"><div class="rt" style="display:flex;align-items:center;gap:8px">${dot(k)}${n}</div><div class="meta">${w}</div></div><span class="k">${v}</span><div class="step" style="margin-left:6px"><span>−</span><span>+</span></div></div>`).join('')}</div>
    <div class="card">${row('Adjust every Monday','From your weight trend',tog(1))}${row('Weekend banking','Eat 150 less on weekdays, more on Saturday',tog(1))}</div>
    <div class="card pad" style="background:#EEEEEA;box-shadow:none"><p class="meta" style="line-height:19px">Your body uses about <b style="color:#17171B">2,600</b> kcal a day. 2,100 loses about 0.5 kg a week. We won't go below 1,600 for you.</p></div>
    <div class="tlink">Reset to suggested</div>
  </div>`);

S('Change your goal', 'Goals are shown as your character, so the choice is visual. New number and date are previewed before anything saves.', `
  ${hdrX('Change goal')}
  <div class="scroll in" style="gap:12px">
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${[['Lose weight','female_fit_beginner',1],['Build muscle','female_average_beginner',0],['Keep weight','female_average_never',0]].map(([a,f,on])=>`<div class="card" style="height:176px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:10px;overflow:hidden;${on?'box-shadow:0 0 0 2px #17171B':''}">${tw(f,140)}<span style="font-size:13px;font-weight:${on?800:600};color:${on?'#17171B':'#5F6068'}">${a}</span></div>`).join('')}</div>
    <div class="meta" style="font-weight:700;margin-top:4px">Pace</div><div class="seg"><span>Gentle</span><span>Steady</span><span class="on">Faster</span></div>
    <div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div class="over">WHAT CHANGES</div>${[['Daily calories','2,100','1,850'],['Protein','110 g','120 g'],['Reach 68 kg','April','March']].map(([a,b,c])=>`<div style="display:flex;justify-content:space-between;font-size:15px"><span style="font-weight:600">${a}</span><span><span class="meta" style="text-decoration:line-through;margin-right:8px">${b}</span><b>${c}</b></span></div>`).join('')}<p class="meta" style="line-height:19px">Faster is harder to stick with. Most people do best on Steady.</p></div>
  </div><div class="foot"><div class="btn">Use 1,850 a day</div></div>`);

S('Measurements', 'Waist and others with their trend. A how-to on the input keeps measurements comparable.', `
  ${hdr('Measurements')}
  <div class="scroll in" style="gap:12px">
    <div class="card pad"><div style="display:flex;justify-content:space-between;align-items:flex-start"><div><div class="meta">Waist</div><div style="font-size:30px;font-weight:800">83 <span class="meta" style="font-size:15px">cm</span></div></div><span class="pill" style="background:${F.fiber.tint};color:${F.fiber.ink}">−3 cm since 1 Dec</span></div><div style="margin-top:12px">${line([86,85.6,85.1,84.8,84.2,83.6,83],310,90)}</div></div>
    <div class="card">${[['Chest','98 cm','−1'],['Hips','102 cm','−2'],['Thigh','58 cm','0'],['Arm','33 cm','+0.5']].map(([a,b,c])=>`<div class="row"><div class="grow rt">${a}</div><span class="meta" style="font-size:14px">${c}</span><span class="k" style="width:64px;text-align:right">${b}</span></div>`).join('')}</div>
    <div class="card pad" style="display:flex;gap:12px;align-items:center">${s('ruler','#5F6068',22)}<p class="meta" style="line-height:19px">Measure in the morning, same spot each time. Every 2 weeks is enough.</p></div>
  </div><div class="foot"><div class="btn">Add measurements</div></div>`);

S('Cycle', 'Optional and private. Explains why the scale jumps and softens targets on hard days.', `
  ${hdr('Cycle')}
  <div class="scroll in" style="gap:12px">
    <div class="card pad" style="display:flex;flex-direction:column;gap:12px"><div style="display:flex;justify-content:space-between;align-items:center"><div><div class="meta">Day 24 of about 29</div><div style="font-size:22px;font-weight:800">Period likely in 5 days</div></div></div>
      <div style="display:grid;grid-template-columns:repeat(29,1fr);gap:2px">${Array.from({length:29},(_,i)=>`<i style="height:${i===23?22:14}px;border-radius:3px;background:${i<5?F.protein.data:i===23?'#17171B':'#E2E2DE'}"></i>`).join('')}</div>
      <p class="meta" style="line-height:19px">Water weight often rises 1 to 2 kg this week. It is not fat; it goes in a few days.</p></div>
    <div class="card">${row('Hide weight jumps this week','Shows the trend only',tog(1))}${row('Gentler workouts on period days','Swaps heavy lower body',tog(1))}${row('Log period','Last: 25 Nov','')}</div>
    <div style="display:flex;gap:10px;padding:0 4px">${s('lock','#5F6068',18)}<p class="meta" style="line-height:19px">Stored only on this phone unless you turn on sync.</p></div>
  </div>`);

S('Health Connect', 'Says what is read and why, in one line each. Nothing is written without asking.', `
  ${hdr('Health Connect')}
  <div class="scroll in" style="gap:12px">
    <div class="card pad" style="display:flex;gap:12px;align-items:center">${tile('fiber','check',44)}<div><div class="nm">Connected</div><div class="meta">Last synced 4 minutes ago</div></div></div>
    <div class="over" style="padding:4px 4px 0">RIPE READS</div>
    <div class="card">${[['Steps','To adjust your calories on active days',1],['Workouts','So gym sessions log themselves',1],['Weight','From your smart scale',1],['Sleep','To go easier after a bad night',0]].map(([a,b,on])=>row(a,b,tog(on))).join('')}</div>
    <div class="over" style="padding:4px 4px 0">RIPE WRITES</div>
    <div class="card">${row('Meals and nutrition','So other apps can see them',tog(0))}</div>
  </div>`);

S('Household', 'Who you cook for, so portions and shopping scale. Each person can have their own target.', `
  ${hdr('Household')}
  <div class="scroll in" style="gap:12px">
    <div class="card">${[['You','2,100 kcal · egg','train'],['Partner','2,400 kcal · non-veg on Sunday','water']].map(([a,b,k])=>`<div class="row"><div style="width:40px;height:40px;border-radius:20px;background:${F[k].tint};display:flex;align-items:center;justify-content:center;font-weight:800;color:${F[k].ink}">${a[0]}</div><div class="grow"><div class="rt">${a}</div><div class="meta">${b}</div></div>${s('chev','#75767E',16)}</div>`).join('')}</div>
    <div class="btn2 lg">${s('plus','#17171B',18,2.4)}Add someone</div>
    <div class="card">${row('Kids eat with us','2 children, smaller portions',tog(0))}${row('Same dinner for everyone','Portions differ, the dish doesn\'t',tog(1))}</div>
    <p class="meta" style="padding:0 4px;line-height:19px">Only your own meals count toward your targets.</p>
  </div>`);

S('Reminders', 'Each reminder says when it fires and the rule that keeps it quiet. Quiet hours are built in.', `
  ${hdr('Reminders')}
  <div class="scroll in" style="gap:12px">
    <div class="card">${[['Meals','At your usual times, if not logged',1],['Water','2 PM and 5 PM',1],['Workout','30 min before, on plan days',1],['Weekly report','Monday, 9 AM',1],['Streak saver','9 PM, if nothing logged',0]].map(([a,b,on])=>row(a,b,tog(on))).join('')}</div>
    <div class="card">${vrow('Quiet hours','10 PM to 7 AM')}${vrow('Most per day','3')}</div>
    <p class="meta" style="padding:0 4px;line-height:19px">Reminders stop on their own if you ignore one kind for a week.</p>
  </div>`);

S('Units', 'Grouped segments; each shows a live example so you can tell which you are used to.', `
  ${hdr('Units')}
  <div class="scroll in" style="gap:14px">
    ${[['Weight',['kg','lb','st'],0,'77.0 kg'],['Height',['cm','ft · in'],0,'172 cm'],['Energy',['kcal','kJ'],0,'2,100 kcal'],['Liquids',['L · ml','fl oz'],0,'250 ml glass']].map(([h,o,on,ex])=>`<div><div style="display:flex;justify-content:space-between;margin-bottom:8px"><span class="nm">${h}</span><span class="meta">${ex}</span></div><div class="seg">${o.map((x,i)=>`<span class="${i===on?'on':''}">${x}</span>`).join('')}</div></div>`).join('')}
    <div><div style="display:flex;justify-content:space-between;margin-bottom:8px"><span class="nm">Week starts on</span></div><div class="seg"><span class="on">Monday</span><span>Sunday</span></div></div>
  </div>`);

S('Appearance', 'Pictures of the real screen in each mode, so the choice is obvious without reading.', `
  ${hdr('Appearance')}
  <div class="scroll in" style="gap:14px">
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">${[['Light','#F6F6F3','#fff','#17171B',0],['Dark','#111113','#1B1B1F','#F2F2F4',0],['Match phone','linear-gradient(90deg,#F6F6F3 50%,#111113 50%)','#fff','#17171B',1]].map(([n,bg,c,ink,on])=>`<div style="display:flex;flex-direction:column;align-items:center;gap:8px"><div style="width:100%;height:170px;border-radius:20px;background:${bg};padding:12px 10px;display:flex;flex-direction:column;gap:6px;${on?'box-shadow:0 0 0 2px #17171B':'box-shadow:var(--shadow)'}"><i style="height:8px;width:60%;border-radius:4px;background:${ink};opacity:.8"></i><i style="height:50px;border-radius:10px;background:${c};${n==='Match phone'?'background:linear-gradient(90deg,#fff 50%,#1B1B1F 50%)':''}"></i><i style="height:22px;border-radius:8px;background:${c};${n==='Match phone'?'background:linear-gradient(90deg,#fff 50%,#1B1B1F 50%)':''}"></i><i style="height:22px;border-radius:8px;background:${c};${n==='Match phone'?'background:linear-gradient(90deg,#fff 50%,#1B1B1F 50%)':''}"></i></div><span class="nm" style="font-size:14px">${n}</span><div class="radio ${on?'on':''}">${on?s('check','#fff',14,3):''}</div></div>`).join('')}</div>
    <div class="card">${row('Larger text','Follows your phone setting','<span class="meta">Phone</span>')}${row('Reduce motion','Fewer animations',tog(0))}${row('Haptics','A light tap when you log',tog(1))}</div>
  </div>`);

S('Ripe Pro', 'Shows what you get with real examples, the price per month, and a free week. No dark patterns.', `
  ${hdrX('Ripe Pro')}
  <div class="scroll in" style="gap:14px">
    <h1 class="q">Spend less time planning, more time eating well</h1>
    <div class="card" style="overflow:hidden">${[['clock','Sunday batch prep','One hour of prep covers your week','water'],['cam','Unlimited photo logs','Free plan includes 3 a day','protein'],['book','Import any recipe','From reels, videos and blogs','carbs'],['users','Plans for the whole family','Up to 5 people','train']].map(([i,a,b,k])=>row(a,b,'',tile(k,i,40))).join('')}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${[['Yearly','₹ 1,999','₹ 167 a month',1],['Monthly','₹ 299','Cancel any time',0]].map(([a,b,c,on])=>`<div class="card pad" style="padding:14px;${on?'box-shadow:0 0 0 2px #17171B':''}"><div style="display:flex;justify-content:space-between"><span class="meta" style="font-weight:700">${a}</span>${on?`<span class="pill" style="background:#17171B;color:#fff;padding:2px 8px;font-size:11px">Save 44%</span>`:''}</div><div style="font-size:22px;font-weight:800;margin-top:6px">${b}</div><div class="meta">${c}</div></div>`).join('')}</div>
  </div><div class="foot"><div class="btn">Try free for 7 days</div><p class="meta" style="text-align:center">We'll remind you 2 days before it ends. Cancel in one tap.</p></div>`);

S('Account, data and help', 'The rarely used things in one calm list. Export is easy; deleting is clearly separate.', `
  ${hdr('Account, data and help')}
  <div class="scroll in" style="gap:12px">
    <div class="card">${row('Signed in with Google','Synced 4 minutes ago','',`<span class="ib g">${s('globe','#17171B')}</span>`)}</div>
    <div class="card">${row('Export my data','Meals, weights and workouts as a file')}${row('Privacy','What we store and why')}${row('Help and feedback','Usually answered within a day')}${row('About Ripe','Version 2.4.0')}</div>
    <div class="card">${row('Sign out','','')}</div>
    <div class="card">${row('<span style="color:#76363D">Delete account</span>','Removes all your data for good','')}</div>
  </div>`);

S('Delete account', 'A real confirmation for a real loss: says what goes, offers export first, needs a typed word.', `
  ${hdrX('Delete account')}
  <div class="scroll in" style="gap:14px">
    <h1 class="q">Delete your account and all your data?</h1>
    <div class="card pad" style="display:flex;flex-direction:column;gap:8px">${['142 logged meals','38 weigh-ins','27 workouts and your plans','Your Ripe Pro subscription is not cancelled here'].map((x,i)=>`<div style="display:flex;gap:10px;align-items:center;font-size:15px;font-weight:600">${s(i===3?'info':'x',i===3?'#5F6068':'#76363D',16,2.4)}${x}</div>`).join('')}</div>
    <p class="lead">This can't be undone. Export first if you might want it later.</p>
    <div class="btn2 lg">Export my data first</div>
    <div class="meta" style="font-weight:700;margin-top:4px">Type DELETE to confirm</div>
    <div class="card pad" style="font-size:16px;font-weight:700;padding:14px 16px;letter-spacing:1px">DELETE<i style="display:inline-block;width:2px;height:18px;background:#17171B;vertical-align:-3px"></i></div>
  </div><div class="foot"><div class="btn" style="background:#76363D">Delete account</div><div class="tlink">Keep my account</div></div>`);

S('Offline', 'Logging never waits for the internet. A quiet line says it will sync; nothing is blocked.', `
  <div class="scroll">
    <div class="top"><div><p class="date">Thursday, 18 December</p><h1>Good evening</h1></div></div>
    <div class="card" style="padding:10px 14px;display:flex;gap:10px;align-items:center;background:#EEEEEA;box-shadow:none">${s('cloud','#5F6068',18)}<span class="meta" style="flex:1">Offline. Saved on this phone, syncs later.</span></div>
    <div class="card pad" style="display:flex;justify-content:space-between;align-items:center"><div><div class="big">370</div><div class="lead" style="font-size:14px;margin-top:4px">kcal left of 2,100</div></div>${ring(.82,92,9,'82%','eaten')}</div>
    <div class="card">${foodRow('train','moon','Dal, rice, 2 rotis, aloo gobi','Dinner · waiting to sync','750')}${foodRow('carbs','sun','Poha with peanuts','Breakfast · 8:10 AM','320')}</div>
    <div class="card pad" style="display:flex;gap:12px;align-items:center">${s('cam','#5F6068',20)}<p class="meta" style="line-height:19px;flex:1">Photos are read when you are back online. Typed meals work now.</p></div>
  </div>${capture()}${nav('Today')}`);
