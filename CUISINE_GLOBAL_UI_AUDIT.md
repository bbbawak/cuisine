# Recipe page UI, November 11

Checked in the browser on the local preview.

The hero photograph loaded and then occupied 0px. The image component turned an absolutely positioned hero into a relative box, so the picture was in the page and invisible. That is fixed. Pecan Pie and Pumpkin Pie both show their plates, including at 390px width.

The tab bar and method chips render as icons. The word "svg" was not in the Pecan Pie text.

The leftover-safety card, the second AI line, and "Read source 1" are no longer above the title. Storage sits with the method. One "AI-assisted recipe" line stays under the description.

Not checked on this pass: every other route (Explore cards, country pages, meal planner, community previews). Those routes read the same recipe payload, and the photo-box fix is in the shared image component.
