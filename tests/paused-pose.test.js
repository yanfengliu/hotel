import assert from 'node:assert/strict';
import test from 'node:test';
import { renderedHeading } from '../src/world.js';

test('jumping a shift sets the exact destination heading and orbiting a paused scene holds its pose',()=>{
  const fromReception=Math.PI/2, onMattress=0;
  assert.equal(renderedHeading(fromReception,onMattress,0,true),onMattress);
  assert.equal(renderedHeading(fromReception,onMattress,0,false),fromReception);
  const walking=renderedHeading(fromReception,onMattress,1/60,false);
  assert.ok(walking>onMattress && walking<fromReception);
});
