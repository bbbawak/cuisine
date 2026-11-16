import assert from 'assert';
import { readStep } from '../../shared/step-guide.js';

describe('step guide', () => {
  it('names the heat and the sign of doneness that the step already wrote', () => {
    const read = readStep('Stir over medium heat for 6 to 8 minutes, until they smell toasted.');
    assert.equal(read.heat, 'Medium heat');
    assert.equal(read.ready, 'Until they smell toasted');
  });

  it('does not treat a water depth as a sign that the food is ready', () => {
    const read = readStep('Pour water until it is about 3 cm deep. The cake is ready when a parcel feels firm.');
    assert.equal(read.ready, 'When a parcel feels firm');
  });

  it('leaves a step alone when it names neither heat nor a sign of doneness', () => {
    assert.deepEqual(readStep('Stir the paste.'), { heat: '', ready: '' });
  });

  it('keeps each heat the step already names, in the order it happens', () => {
    const read = readStep('Bring it to a boil over high heat. Lower the heat to medium and steam until the parcel feels firm.');
    assert.equal(read.heat, 'High heat, then Medium heat, then Steam');
    assert.equal(read.ready, 'Until the parcel feels firm');
  });
});
