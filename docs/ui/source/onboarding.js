const fig = (bw, c='#17171B', h=120) => `<svg width="${h*.5}" height="${h}" viewBox="0 0 60 120"><circle cx="30" cy="13" r="9" fill="${c}"/><rect x="${30-bw/2}" y="26" width="${bw}" height="48" rx="${Math.min(bw/2.4,14)}" fill="${c}"/><rect x="${30-bw/2+3}" y="70" width="${bw/2-5}" height="46" rx="6" fill="${c}"/><rect x="${32}" y="70" width="${bw/2-5}" height="46" rx="6" fill="${c}"/></svg>`;
const sec = (name, n, of) => obTop(n, of, name);
const foot = (label='Continue', extra='') => `<div class="foot">${extra}<div class="btn">${label}</div></div>`;

S('Welcome', 'One sentence on what Ripe does, then what you get. "Get started" is the only strong button.', `
  <div style="flex:1;display:flex;flex-direction:column;padding:96px 24px 0;gap:22px">
    <div style="width:64px;height:64px;border-radius:20px;background:#17171B;display:flex;align-items:center;justify-content:center">${s('leaf','#fff',30,2.2)}</div>
    <h1 style="font-size:38px;line-height:44px;letter-spacing:-1px">Eat well and train well, without counting all day.</h1>
    <div style="display:flex;flex-direction:column;gap:16px;margin-top:6px">${[['protein','cam','Snap a plate, type it or say it','Logged in seconds'],['carbs','cal','A meal plan that fits your day','Indian food, your cooking time'],['train','dumb','Workouts built for you','At home or in the gym']].map(([k,i,a,b])=>`<div style="display:flex;gap:14px;align-items:center">${tile(k,i)}<div><div class="nm">${a}</div><div class="meta">${b}</div></div></div>`).join('')}</div>
  </div>
  <div class="foot"><div class="btn">Get started</div><div class="tlink">I already have an account</div></div>`);

S('Sex', 'Tapping an answer moves on by itself, so there is no button to find. Says why it is asked.', `
  ${sec('About you',1,5)}
  <div class="scroll" style="padding-top:26px">
    <h1 class="q">What sex should we use for your plan?</h1>
    <p class="lead">It changes how many calories your body uses.</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:6px">${[['Female','female_average_never'],['Male','male_average_never']].map(([n,f])=>`<div class="card" style="height:300px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:16px;gap:6px;overflow:hidden">${tw(f,240)}<div class="nm">${n}</div></div>`).join('')}</div>
    <div style="flex:1"></div>
    <div style="display:flex;gap:10px;align-items:flex-start">${s('lock','#5F6068',18)}<p class="meta" style="line-height:19px">Stays on your phone and in your account. Never shared or sold.</p></div>
  </div>`);

S('Why you are doing this', 'Several answers allowed. Ripe brings these words back on the days you want to quit.', `
  ${sec('About you',1,5)}
  <div class="scroll" style="padding-top:26px;gap:10px">
    <h1 class="q">Why are you really doing this?</h1>
    <p class="lead" style="margin-bottom:4px">Pick all that apply. On hard days we'll remind you.</p>
    ${opt('My health','Feel better, live longer',true,'fiber','heart',1)}
    ${opt('My family','Keep up with the people I love',false,'water','users',1)}
    ${opt('Confidence','Like what I see in the mirror',true,'protein','star',1)}
    ${opt('To get strong','Lift more, move better',false,'train','dumb',1)}
    ${opt('A big day','A wedding, a trip, an event',false,'carbs','cal',1)}
  </div>${foot()}`);

S('A big day', 'Only shown if you picked "A big day". Skipping is a real choice, not a hidden link.', `
  ${sec('About you',1,5)}
  <div class="scroll" style="padding-top:26px">
    <h1 class="q">When is the big day?</h1>
    <p class="lead">We'll pace your plan to be ready by then.</p>
    <div style="display:grid;grid-template-columns:1fr 1.4fr 1fr;margin-top:30px">${wheel(['12','13','14','15','16'],2)}${wheel(['Jan','Feb','Mar','Apr','May'],2)}${wheel(['2025','2026','2027','2028','2029'],2)}</div>
    <div class="card pad" style="display:flex;gap:12px;align-items:center;margin-top:10px">${tile('carbs','flag',40)}<div><div class="nm">12 weeks from today</div><div class="meta">Enough time to lose about 6 kg safely</div></div></div>
  </div>${foot('Continue','<div class="btn2 lg">No fixed date yet</div>')}`);

S('Year of birth', 'A wheel starts at a likely year, so most people scroll a little, not from 1900.', `
  ${sec('About you',2,5)}
  <div class="scroll" style="padding-top:26px">
    <h1 class="q">What year were you born?</h1>
    <p class="lead">Your body uses a little less energy each decade.</p>
    <div style="margin-top:40px">${wheel(['1993','1994','1995','1996','1997','1998','1999'],3)}</div>
    <p class="meta" style="text-align:center">You'll be 30 this year</p>
  </div>${foot()}`);

S('Health check', 'Conditions soften the plan instead of blocking it. Each answer says what it changes.', `
  ${sec('About you',2,5)}
  <div class="scroll" style="padding-top:26px;gap:10px">
    <h1 class="q">Does any of this apply to you?</h1>
    <p class="lead" style="margin-bottom:4px">These don't stop your plan. They make it gentler.</p>
    ${opt('None of these','',false,null,null,1)}
    ${opt('PCOS or PCOD','Steady pace, more protein, fewer refined carbs',true,null,null,1)}
    ${opt('Hypothyroidism','Steady pacing, no crash cuts',false,null,null,1)}
    ${opt('Prediabetes','Carbs spread through the day',false,null,null,1)}
    ${opt('Pregnant or breastfeeding','No weight loss target',false,null,null,1)}
    <div style="display:flex;gap:10px;padding:2px 4px">${s('info','#5F6068',18)}<p class="meta" style="line-height:19px">Ripe is not medical advice. Check big changes with your doctor.</p></div>
  </div>${foot()}`);

S('Height', 'A ruler you drag, with the unit switch right there. No keyboard needed.', `
  ${sec('About you',3,5)}
  <div class="scroll" style="padding-top:26px;align-items:stretch">
    <h1 class="q">How tall are you?</h1>
    <div class="seg" style="width:180px;margin-top:6px"><span class="on">cm</span><span>ft · in</span></div>
    <div style="display:flex;align-items:baseline;gap:8px;justify-content:center;margin-top:40px"><span class="big" style="font-size:72px;line-height:74px">172</span><span style="font-size:20px;font-weight:700;color:var(--t2)">cm</span></div>
    <div style="position:relative;height:90px;margin:20px -20px 0;overflow:hidden"><div style="display:flex;gap:9px;justify-content:center;align-items:flex-start">${Array.from({length:40},(_,i)=>`<i style="width:2px;height:${i%10===0?44:i%5===0?32:20}px;background:${i===20?'#17171B':'#C4C5CB'};flex:none;${i===20?'height:56px;width:3px':''}"></i>`).join('')}</div><div style="display:flex;justify-content:space-around;font-size:13px;color:var(--t2);font-weight:600;padding:8px 60px 0"><span>160</span><span>170</span><span>180</span></div></div>
    <p class="meta" style="text-align:center">5 ft 8 in</p>
  </div>${foot()}`);

S('Weight', 'Typing is faster than scrolling for weight. A number pad opens straight away.', `
  ${sec('About you',3,5)}
  <div class="scroll" style="padding-top:26px">
    <h1 class="q">What do you weigh today?</h1>
    <p class="lead">Morning weight is best, but a guess is fine.</p>
    <div class="seg" style="width:180px"><span class="on">kg</span><span>lb</span></div>
    <div style="display:flex;align-items:baseline;gap:8px;justify-content:center;margin-top:24px"><span class="big" style="font-size:72px;line-height:74px">77.4</span><i style="width:3px;height:56px;background:#17171B;margin-left:-4px;align-self:center"></i><span style="font-size:20px;font-weight:700;color:var(--t2)">kg</span></div>
  </div><div class="foot" style="padding-bottom:12px"><div class="btn">Continue</div></div>${numpad()}`);

S('Waist (optional)', 'Optional steps say so in the title, and "Skip" is as visible as "Continue".', `
  ${sec('About you',4,5)}
  <div class="scroll" style="padding-top:26px">
    <h1 class="q">Your waist, if you know it</h1>
    <p class="lead">It tracks fat loss better than the scale. You can add it later.</p>
    <div class="card" style="height:190px;display:flex;align-items:center;justify-content:center;gap:18px;overflow:hidden;padding-right:12px"><div style="width:150px;height:190px;overflow:hidden;position:relative;flex:none">${tw('female_average_never',420,'position:absolute;left:50%;transform:translateX(-50%);top:-88px')}<svg width="150" height="190" style="position:absolute;inset:0"><path d="M36 100 Q75 114 114 100" fill="none" stroke="#17171B" stroke-width="3" stroke-dasharray="6 4" stroke-linecap="round"/></svg></div><div style="display:flex;flex-direction:column;gap:8px;max-width:150px"><div class="nm">Around the belly button</div><div class="meta" style="line-height:18px">Breathe out, tape snug but not tight.</div></div></div>
    <div style="display:flex;align-items:center;justify-content:space-between" class="card pad"><span class="nm">Waist</span><div style="display:flex;align-items:center;gap:10px"><div class="step"><span>−</span><em>86</em><span>+</span></div><span class="meta">cm</span></div></div>
  </div>${foot('Continue','<div class="tlink">Skip for now</div>')}`);

S('Exercise', 'Plain answers with real examples ("A class, a game, a run") instead of "moderately active".', `
  ${sec('Your week',4,5)}
  <div class="scroll" style="padding-top:26px;gap:10px">
    <h1 class="q">How much do you exercise?</h1>
    <p class="lead" style="margin-bottom:4px">Workouts or sports only. Walking comes next.</p>
    ${opt('Not at the moment','That is a fine place to start',false)}
    ${opt('Once or twice a week','A class, a game, a run',false)}
    ${opt('3 or 4 times a week','Regular gym or sport',true)}
    ${opt('5 or more times a week','Training most days',false)}
  </div>`);

S('Daily movement', 'Separates job and walking from workouts, because they burn more than most people think.', `
  ${sec('Your week',4,5)}
  <div class="scroll" style="padding-top:26px;gap:10px">
    <h1 class="q">What's your day like?</h1>
    <p class="lead" style="margin-bottom:4px">Apart from exercise.</p>
    ${opt('Mostly sitting','Desk job, under 5,000 steps',true,'grey','phone')}
    ${opt('On my feet a bit','Some walking, 5,000 to 8,000',false,'water','walk')}
    ${opt('On my feet a lot','Retail, teaching, 8,000 to 12,000',false,'fiber','walk')}
    ${opt('Physical work','Lifting, building, farm work',false,'carbs','box')}
    <div style="display:flex;gap:10px;padding:2px 4px">${s('bulb','#5F6068',18)}<p class="meta" style="line-height:19px">Connect Health later and we'll use your real steps.</p></div>
  </div>`);

S('Push-ups', 'A playful fitness test that sets workout difficulty. "Not sure?" invites trying it now.', `
  ${sec('Training',4,5)}
  <div class="scroll" style="padding-top:26px">
    <h1 class="q">How many push-ups can you do in a row?</h1>
    <p class="lead">Proper ones, no rest. Not sure? Try now, we'll wait.</p>
    <div style="display:flex;align-items:center;justify-content:center;gap:22px;margin-top:30px"><span class="ib g" style="width:56px;height:56px;border-radius:28px">${s('minus','#17171B',24,2.4)}</span><span class="big" style="font-size:80px;line-height:82px;min-width:120px;text-align:center">12</span><span class="ib g" style="width:56px;height:56px;border-radius:28px">${s('plus','#17171B',24,2.4)}</span></div>
    <div class="chips" style="justify-content:center"><span class="chip">0</span><span class="chip">1 to 5</span><span class="chip on">6 to 15</span><span class="chip">16 to 30</span><span class="chip">30+</span></div>
    <div class="card pad" style="display:flex;gap:12px;align-items:center;margin-top:8px">${tile('train','dumb',40)}<div><div class="nm">Good base</div><div class="meta">We'll start you on standard push-ups</div></div></div>
  </div>${foot()}`);

S('Joints and injuries', 'Body areas as chips. The reason is visible: we pick safer exercises.', `
  ${sec('Training',4,5)}
  <div class="scroll" style="padding-top:26px">
    <h1 class="q">Any joint pain or injuries?</h1>
    <p class="lead">We'll leave out exercises that stress them and use safer ones.</p>
    <div class="chips" style="margin-top:6px">${['Neck','Shoulders','Elbows','Wrists','Lower back','Hips','Knees','Ankles'].map(c=>`<span class="chip ${c==='Lower back'||c==='Knees'?'on':''}" style="height:44px;border-radius:22px;padding:0 18px;font-size:15px">${c}</span>`).join('')}</div>
    <div class="card pad" style="display:flex;flex-direction:column;gap:10px;margin-top:6px"><div class="over">WE'LL ADJUST</div>${[['Deep squats','Box squats'],['Deadlifts','Hip thrusts'],['Jump lunges','Step-ups']].map(([a,b])=>`<div style="display:flex;align-items:center;gap:10px;font-size:15px;font-weight:600"><span style="color:var(--t2);text-decoration:line-through">${a}</span>${s('chev','#75767E',14)}<span>${b}</span></div>`).join('')}</div>
  </div>${foot('Continue','<div class="btn2 lg">No joint pain or injuries</div>')}`);

S('Body today', 'Your own characters, not photos, so nobody compares themselves with a model. Kind labels; "closest" keeps it low-stakes.', `
  ${sec('Goal',5,5)}
  <div class="scroll" style="padding-top:26px">
    <h1 class="q">Which shape looks most like yours?</h1>
    <p class="lead">Just the closest one.</p>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:6px">${['ultra_lean','lean','fit','average','obese','severely_obese'].map((f,i)=>`<div class="card" style="height:206px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:10px;gap:4px;overflow:hidden;${i===3?'box-shadow:0 0 0 2px #17171B':''}">${tw('female_'+f+'_never',170)}<span class="meta" style="${i===3?'color:#17171B;font-weight:700':''}">${['Very lean','Lean','Toned','Average','Soft','Fuller'][i]}</span></div>`).join('')}</div>
  </div>${foot()}`);

S('Goal', 'You today and you at your goal, as the same character. The pace and date sit right below.', `
  ${sec('Goal',5,5)}
  <div class="scroll" style="padding-top:26px">
    <h1 class="q">Where do you want to get to?</h1>
    <div class="card pad" style="display:flex;align-items:flex-end;justify-content:space-around;margin-top:6px;padding:14px 10px 16px;overflow:hidden">${[['Today','77.4 kg','female_average_never','opacity:.5'],['Goal','68 kg','female_fit_beginner','']].map(([a,b,f,st])=>`<div style="display:flex;flex-direction:column;align-items:center;gap:4px">${tw(f,250,st)}<div class="meta">${a}</div><div class="nm">${b}</div></div>`).join(`<div style="align-self:center">${s('chev','#75767E',28)}</div>`)}</div>
    <div class="card pad" style="display:flex;justify-content:space-between;align-items:center"><span class="nm">Goal weight</span><div style="display:flex;gap:10px;align-items:center"><div class="step"><span>−</span><em>68</em><span>+</span></div><span class="meta">kg</span></div></div>
    <div><div class="meta" style="margin-bottom:8px">Pace</div><div class="seg"><span>Gentle</span><span class="on">Steady</span><span>Faster</span></div><p class="meta" style="margin-top:8px;text-align:center">0.5 kg a week · around April</p></div>
  </div>${foot()}`);

S('Making your plan', 'Real steps with ticks, so the wait feels like work being done for you.', `
  <div class="scroll" style="padding-top:130px;align-items:center;text-align:center;gap:18px">
    ${ring(.66,120,10,'66%','')}
    <h1 class="q">Making your plan</h1>
    <div class="card pad" style="width:100%;display:flex;flex-direction:column;gap:14px;text-align:left;margin-top:10px">${[['Worked out what your body uses',2],['Set a safe pace for PCOS',2],['Picked your protein target',2],['Building your first week of meals',1],['Choosing your workouts',0]].map(([a,d])=>`<div style="display:flex;align-items:center;gap:12px;font-size:15px;font-weight:600;color:${d?'var(--ink)':'var(--t2)'}">${d===2?checkDot(1):d===1?spinner(22):checkDot(0)}${a}</div>`).join('')}</div>
  </div>`);

S('Your plan', 'The number arrives with its working, a date, and your character at the goal, small, next to the number it depends on.', `
  <div class="scroll" style="padding-top:64px">
    <div style="display:flex;align-items:flex-end;justify-content:space-between;height:150px;margin-top:-10px"><div style="padding-bottom:6px"><p class="over">YOUR DAILY TARGET</p><div style="display:flex;align-items:baseline;gap:8px"><div class="big" style="font-size:60px;line-height:62px">2,100</div><span style="font-size:18px;font-weight:700;color:var(--t2)">kcal</span></div></div><div style="display:flex;flex-direction:column;align-items:center">${tw('female_fit_beginner',150)}</div></div>
    <div class="card pad" style="display:flex;flex-direction:column;gap:10px">${[['Your body uses','2,600'],['To lose 0.5 kg a week','− 500'],['Your target','2,100']].map(([l,v],i)=>`<div style="display:flex;justify-content:space-between;font-size:15px;${i===2?'font-weight:800;border-top:1px solid var(--line);padding-top:10px':'font-weight:500;color:var(--t2)'}"><span>${l}</span><span class="num">${v}</span></div>`).join('')}</div>
    <div class="macros">${[['Protein','protein',110],['Carbs','carbs',240],['Fat','fat',70]].map(([n,k,v])=>`<div class="m" style="background:${F[k].tint};color:${F[k].ink}"><div class="l">${n}</div><div class="v" style="font-size:20px">${v} g</div></div>`).join('')}</div>
    <div class="card" style="overflow:hidden">${row('Reach 68 kg around April','9 kg in about 18 weeks','',tile('fiber','flag',40))}${row('3 workouts a week','45 min, home or gym','',tile('train','dumb',40))}</div>
    <p class="meta" style="text-align:center">It adjusts every Monday from what you actually eat and weigh.</p>
  </div>${foot('Start with 2,100','<div class="tlink" style="order:2">Adjust the pace</div>')}`);

S('Reminders', 'Shows the real messages before the system prompt, with a cap of 3 a day. "Not now" is equal.', `
  <div class="scroll" style="padding-top:64px">
    <h1 class="q">A nudge at the times you eat</h1>
    <p class="lead">Only if you haven't logged yet. Never more than 3 a day.</p>
    <div style="background:#2C2C33;border-radius:30px;padding:16px;display:flex;flex-direction:column;gap:8px;margin-top:6px">
      <div style="color:#fff;text-align:center;font-size:44px;font-weight:300;letter-spacing:-1px;margin:6px 0 4px">1:40</div>
      ${[['Lunch?','Tap to log dal, rotis and curd again.','now'],['Ripe','Water: you are at 1 of 2.5 L.','2h ago']].map(([a,b,c])=>`<div style="background:rgba(255,255,255,.9);border-radius:18px;padding:12px 14px;display:flex;gap:12px;align-items:center"><div class="tile" style="width:36px;height:36px;border-radius:10px;background:#17171B">${s('leaf','#fff',18)}</div><div style="flex:1"><div style="display:flex;justify-content:space-between;font-size:14px;font-weight:800">${a}<span class="meta" style="font-weight:500">${c}</span></div><div style="font-size:14px;font-weight:500">${b}</div></div></div>`).join('')}
    </div>
    <div class="card">${[['Meals','At your usual times',1],['Water','Twice in the afternoon',1],['Weekly report','Monday, 9 AM',1]].map(([a,b,on])=>row(a,b,tog(on))).join('')}</div>
  </div>${foot('Turn on reminders','<div class="tlink" style="order:2">Not now</div>')}`);

S('Save your plan', 'Sign-in comes after value, not before. Your plan is already made and waiting.', `
  <div class="scroll" style="padding-top:96px;gap:18px">
    <div style="width:64px;height:64px;border-radius:20px;background:${F.fiber.tint};display:flex;align-items:center;justify-content:center">${s('check',F.fiber.ink,30,2.6)}</div>
    <h1 class="q">Your plan is ready. Save it?</h1>
    <p class="lead">So it's there on a new phone, and meals sync across devices.</p>
    <div style="display:flex;flex-direction:column;gap:10px;margin-top:10px">
      <div class="btn" style="background:#fff;color:#17171B;box-shadow:var(--shadow)">${s('globe','#17171B',20)}Continue with Google</div>
      <div class="btn">${s('apple','#fff',20)}Continue with Apple</div>
      <div class="btn2 lg">${s('mail','#17171B',20)}Continue with email</div>
    </div>
    <div style="flex:1"></div>
    <div class="tlink">Not now, keep it on this phone</div>
    <p class="meta" style="text-align:center;line-height:19px">By continuing you agree to the Terms and Privacy Policy.</p>
  </div>`);
