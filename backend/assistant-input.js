export function assistantMessages(input) {
 const invalid=()=>Object.assign(new Error('Ask a question using up to 2000 characters per message.'),{status:400});
 if(!Array.isArray(input)||!input.length||input.length>24)throw invalid();
 const messages=input.map(row=>{
  if(!row||!['user','assistant'].includes(row.role)||typeof row.content!=='string'||!row.content.trim()||row.content.length>2000)throw invalid();
  return {role:row.role,content:row.content.trim()};
 });
 if(messages[messages.length-1].role!=='user')throw invalid();
 return messages.slice(-8);
}
