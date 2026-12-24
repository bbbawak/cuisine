const MINUTE = 60000;
const error = (message) => ({ ok: false, error: message });
const key = (name) => name.trim().toLowerCase();
const printable = (time) => new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export function dinnerSnapshot(plan, now = Date.now()) {
  if (!plan) return error('There is no active dinner plan.');
  const serveAt = Math.max(plan.targetAt, now, ...plan.dishes.map((dish) => dish.state === 'running' ? Math.max(now, dish.finishAt) : dish.state === 'waiting' ? now + dish.minutes * MINUTE : dish.finishAt));
  const dishes = plan.dishes.map((dish) => ({
    ...dish,
    ...dish.state === 'waiting' ? { startAt: serveAt - dish.minutes * MINUTE, finishAt: serveAt } : {},
  })).sort((a, b) => a.startAt - b.startAt);
  return {
    ok: true,
    targetAt: plan.targetAt,
    serveAt,
    target: printable(plan.targetAt),
    estimatedServingTime: printable(serveAt),
    lateByMinutes: Math.max(0, Math.ceil((serveAt - plan.targetAt) / MINUTE)),
    dishes: dishes.map((dish) => ({
      ...dish,
      start_label: printable(dish.startAt),
      finish_label: printable(dish.finishAt),
      ...(dish.state === 'running' ? { minutes_left: Math.max(0, Math.ceil((dish.finishAt - now) / MINUTE)) } : {}),
    })),
    timers: plan.timers.map((timer) => ({ ...timer, secondsLeft: Math.max(0, Math.ceil((timer.endsAt - now) / 1000)) })),
  };
}

export function applyDinnerAction(previous, action, args, now = Date.now()) {
  let plan = previous;
  if (action === 'start_dinner_timer' || action === 'change_dinner_timer') {
    if (typeof args?.label !== 'string' || !args.label.trim() || args.label.length > 100 ||
        !Number.isInteger(args.seconds) || args.seconds <= 0 || args.seconds > 86400) {
      return { plan, result: error('Give a timer name and a whole number of seconds between 1 and 86400.') };
    }
  }
  if (action === 'plan_dinner') {
    if (plan?.timers.some((timer) => timer.endsAt > now)) return { plan, result: error('Active dinner timers are running. Keep the current plan or cancel those timers before replacing it.') };
    if (new Set(args.dishes.map((dish) => key(dish.name))).size !== args.dishes.length) {
      return { plan, result: error('Give each dish a distinct name.') };
    }
    const target = new Date(now);
    if (args.day === 'tomorrow') target.setDate(target.getDate() + 1);
    target.setHours(args.hour, args.minute, 0, 0);
    if (target.getTime() <= now) return { plan, result: error('That serving time has already passed today. Confirm a future time.') };
    plan = {
      targetAt: target.getTime(),
      dishes: args.dishes.map((dish) => ({ ...dish, state: 'waiting', startAt: target.getTime() - dish.minutes * MINUTE, finishAt: target.getTime() })),
      timers: [],
    };
  } else if (!plan && action === 'start_dinner_timer') {
    if (!String(args?.label || '').trim() || !Number.isFinite(Number(args.seconds))) return { plan, result: error('Name the timer and how long it should run.') };
    plan = {
      targetAt: now + Number(args.seconds) * 1000,
      dishes: [],
      timers: [{ label: String(args.label).trim(), endsAt: now + Number(args.seconds) * 1000, alerted: false }],
    };
  } else if (!plan) {
    return { plan, result: error('Set up a dinner plan first.') };
  } else if (action === 'revise_dinner_plan') {
    const target = new Date(now);
    if (args.day === 'tomorrow') target.setDate(target.getDate() + 1);
    target.setHours(args.hour, args.minute, 0, 0);
    if (target.getTime() <= now) return { plan, result: error('Choose a future serving time.') };
    plan = { ...plan, targetAt: target.getTime() };
  } else if (action === 'replace_dinner_dish') {
    const dish = plan.dishes.find(item => key(item.name) === key(args.dish));
    if (!dish || dish.state !== 'waiting') return { plan, result: error('Only a dish that has not started can be replaced.') };
    if (plan.dishes.some(item => item !== dish && key(item.name) === key(args.name))) {
      return { plan, result: error('That replacement is already in the dinner plan.') };
    }
    plan = { ...plan, dishes: plan.dishes.map(item => item === dish ? { ...item, name: args.name, minutes: args.minutes } : item) };
  } else if (action === 'update_dinner_dish') {
    const dish = plan.dishes.find((entry) => key(entry.name) === key(args.dish));
    if (!dish) return { plan, result: error('That dish is not in the plan. Read the dinner plan to check its name.') };
    if (dish.state === 'done' && args.state !== 'done') return { plan, result: error('This dish is already marked done.') };
    if (args.state === 'estimate' && args.remaining_minutes == null) return { plan, result: error('How many minutes does this dish still need?') };
    const updated = args.state === 'done'
      ? { ...dish, state: 'done', startAt: dish.state === 'waiting' ? now : dish.startAt, finishAt: dish.state === 'done' ? dish.finishAt : now }
      : args.state === 'estimate' && dish.state === 'waiting'
        ? { ...dish, minutes: args.remaining_minutes }
        : { ...dish, state: 'running', startAt: dish.state === 'running' ? dish.startAt : now, finishAt: now + (args.remaining_minutes ?? dish.minutes) * MINUTE };
    if (args.state === 'started' && dish.state === 'running' && args.remaining_minutes == null) return { plan, result: dinnerSnapshot(plan, now) };
    plan = { ...plan, dishes: plan.dishes.map((item) => item === dish ? updated : item) };
  } else if (action === 'start_dinner_timer') {
    if (plan.timers.some((timer) => key(timer.label) === key(args.label) && timer.endsAt > now)) return { plan, result: error('A timer with that name is already running.') };
    if (plan.timers.filter((timer) => timer.endsAt > now).length >= 12) return { plan, result: error('There are already twelve running dinner timers.') };
    plan = { ...plan, timers: [...plan.timers.filter((timer) => timer.endsAt > now || !timer.alerted), { label: args.label, endsAt: now + args.seconds * 1000, alerted: false }].slice(-24) };
  } else if (action === 'change_dinner_timer') {
    const timer = plan.timers.find(entry => key(entry.label) === key(args.label) && entry.endsAt > now);
    if (!timer) return { plan, result: error('No running dinner timer matches that name.') };
    plan = { ...plan, timers: plan.timers.map(entry => entry === timer ? { ...entry, endsAt: now + args.seconds * 1000, alerted: false } : entry) };
  } else if (action === 'cancel_dinner_timer') {
    const timer = plan.timers.find((entry) => key(entry.label) === key(args.label) && entry.endsAt > now);
    if (!timer) return { plan, result: error('No running dinner timer matches that name.') };
    plan = { ...plan, timers: plan.timers.filter((entry) => entry !== timer) };
  } else if (action !== 'get_dinner_plan') {
    return { plan, result: error('That dinner action is unavailable.') };
  }
  return { plan, result: { ...dinnerSnapshot(plan, now), action } };
}
