import { runAgent } from '../agent.js';
import { everydayReply } from '../../shared/chloe-everyday.js';
import assert from 'node:assert/strict';
import { weatherForecast } from '../chloe-weather.js';
import { topicAside, steakSaltMeasure, foodSafetyReply } from '../../shared/chloe-production.js';
import { admitChloeAudio } from '../../shared/chloe-voice-gate.js';

describe('Chloe interruptions and grounded answers', () => {
  const now = new Date('2026-11-23T02:30Z'); // still Sunday near Atlanta
  const periods = [
    { startTime:'2026-11-22T21:00:00-05:00', endTime:'2026-11-22T22:00:00-05:00', temperature:52, temperatureUnit:'F', shortForecast:'Clear' },
    { startTime:'2026-11-23T06:00:00-05:00', isDaytime:true, temperature:68, temperatureUnit:'F', shortForecast:'Sunny' },
  ];
  const fetcher = async url => Response.json(url.includes('zippopotam') ? { places:[{ latitude:'33', longitude:'-84', 'place name':'McDonough' }] }
    : url.includes('/points/') ? { properties: { forecast:'https://api.weather.gov/gridpoints/FFC/12,22/forecast', forecastHourly:'https://api.weather.gov/gridpoints/FFC/12,22/forecast/hourly', timeZone:'America/New_York' } }
    : { properties: { periods } });
  it('answers a correction with the local next-day forecast and preserves the active cook', async () => {
    const cook = { activeRecipeId:'soup' };
    const intent = topicAside('No, I asked about tomorrow’s weather in 30253', cook);
    assert.equal(intent.returnTo, 'meal');
    assert.match((await weatherForecast(intent.zip, intent.tomorrow, fetcher, now)).say, /68°F tomorrow.*Sunny/);
    assert.match((await weatherForecast(intent.zip, false, fetcher, now)).say, /52°F this hour/);
    assert.deepEqual(cook, { activeRecipeId:'soup' });
    assert.equal(admitChloeAudio('30253', { active:true, spoken:intent.say }), true);
  });
  it('answers a clock or arithmetic interruption without consuming cooking instructions', () => {
    assert.equal(everydayReply('Chloe, what is 1.5 times 4?'), '6.');
    assert.match(everydayReply('What time is it?', now), /It’s/);
    assert.match(everydayReply('Calculate 2 divided by 0'), /undefined/);
    assert.equal(everydayReply('What time is the rice ready?'), '');
  });
  it('handles a weather ZIP after pantry conversation without running grocery lookup on the agent endpoint', async () => {
    const cook = { kind:'recipe', recipeId:'soup', step:2 };
    const first = await runAgent({ message:'What is the weather tomorrow?', context:{lastTurn:cook} });
    assert.equal(admitChloeAudio('Check 30253.', { active:true, spoken:first.reply }), true);
    assert.equal(topicAside('Check 30253.'), null);
    assert.equal(topicAside('Buy groceries near 30253', {}, first.reply), null);
    const next = await runAgent({ message:'Check 30253.', context:{lastTurn:cook}, history:[{role:'assistant',content:first.reply}],
      forecast:(zip, tomorrow) => weatherForecast(zip,tomorrow,fetcher,now) });
    assert.deepEqual(next.used,['weather']);
    assert.deepEqual(next.chefTurn,cook);
    assert.match(next.reply,/68°F tomorrow/);
  });
  it('carries the requested hour through a ZIP prompt and selects the local hourly forecast', async () => {
    const first = topicAside('What is gonna be the weather at 8 p.m.?');
    assert.equal(first.hour, 20);
    const next = topicAside('Check 30253', {}, first.say);
    assert.equal(next.hour, 20);
    assert.equal(next.zip, '30253');
    const clock = new Date('2026-11-22T22:30Z');
    const hourPeriod = { ...periods[0], startTime:'2026-11-22T20:00:00-05:00', endTime:'2026-11-22T21:00:00-05:00' };
    const hourlyFetcher = async url => url.endsWith('/forecast/hourly')
      ? Response.json({ properties: { periods: [hourPeriod, ...periods] } })
      : fetcher(url);
    const result = await weatherForecast(next.zip, next.tomorrow, hourlyFetcher, clock, next.hour);
    assert.match(result.say, /52°F at 8 p.m. today/);
    assert.equal(result.validFrom, hourPeriod.startTime);
    await assert.rejects(weatherForecast(next.zip, false, hourlyFetcher, clock, 19), /No current forecast/);
  });
  it('rejects stale data and provider failures', async () => {
    await assert.rejects(weatherForecast('30253', false, fetcher, new Date('2026-12-01')), /current forecast/);
    await assert.rejects(weatherForecast('30253', false, async () => new Response(null,{status:503})), /unavailable/);
  });
  it('rejects playback containing the wake name and keeps decimal measurements intact', () => {
    assert.equal(admitChloeAudio('Hey Chloe, what is for dinner?', {active:true,spoken:'Hey Chloe, what is for dinner?',playbackRecent:true}), false);
    assert.equal(steakSaltMeasure('12.5-ounce steak about an inch thick').ounces, 12.5);
    assert.equal(steakSaltMeasure('12-ounce steak about an inch thick, coarse salt'), null);
    assert.match(foodSafetyReply('My chicken is brown outside but raw inside'), /165°F/);
  });
});
