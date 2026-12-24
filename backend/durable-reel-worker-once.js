import {runConfiguredDurableReelOnce} from './durable-reel-runtime.js';
const command=process.argv.slice(2).join(' ');
try{
 const outcome=await runConfiguredDurableReelOnce({explicit:command==='--run-one-durable-reel'});
 const status=['ready','idle','queued','failed','lease-lost','disabled'].includes(outcome.status)?outcome.status:'failed';
 console.log(JSON.stringify({status}));
 if(!['ready','idle'].includes(status))process.exitCode=2;
}catch{console.error(JSON.stringify({status:'failed'}));process.exitCode=2;}
