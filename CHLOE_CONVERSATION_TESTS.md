# Chloe conversation tests

These are routing and local-reply checks. They do not prove the microphone, the model, or speech playback.

| ID | Input | Expected | Actual | Result |
| --- | --- | --- | --- | --- |
| C01 | Hey Chloe | Chat, no recipe | kind chat, local hello | Pass |
| C02 | Can you hear me? | Mic check, no dish | kind chat, mode mic_check. Spoken local reply matches “can hear you”. Typed path says the message was received. | Pass |
| C03 | Are you hungry? | Banter, no catalog | kind chat, local reply mentions hungry, snack, craving, or chatting. Zero recipes. | Pass after fix |
| C04 | I've had a terrible day. I'm too tired to cook. | Easy meal lookup | kind decide, mode surprise, care ease, trusted lookup | Pass for routing. The model reply was not called. |
| C05 | I only have $15 until Friday. | No invented total | care budget, budget 15, instruction says the catalog does not store prices | Pass for the instruction. No live quote was fetched. |
| C06 | I miss the food my mother used to make in Cameroon. | Ask Ndole, Eru, or Koki | Local reply names those three and opens a recipe only after a choice | Pass |
| C07 | I ruined dinner. | Troubleshoot | kind troubleshoot | Pass for routing. No recovery steps were generated. |
| C08 | I've never cooked chicken before. | Recipe, beginner | kind recipe, dish chicken, care beginner | Pass for routing. The recipe card was not opened in the browser. |
| C09 | What do you think I should cook? | Ideas, no tool loop | Local line names egg fried rice, red lentil soup, black bean quesadillas | Pass |

Defect found and fixed: “Are you hungry?” and “How are you?” were using the same hello as “Hey Chloe”. Directed questions now use `chatBanterLine`. A short hello still uses the hello line.
