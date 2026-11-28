'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {journey,lines}=require('../content/fixtures/demo');
const {fallbackDungeon}=require('../backend/agent/dungeon-agent');
const {createDungeonGame}=require('../backend/agent/dungeon');

function questions(dungeon){
  return [...dungeon.levels.flatMap(level=>[
    level.lesson.check,...level.entities.filter(entity=>entity.kind==='note'||entity.kind==='npc')
  ]),dungeon.final.lesson.check];
}

test('each new game spreads answers across A, B and C without changing their meaning',()=>{
  const source=fallbackDungeon(journey,lines);
  const original=structuredClone(source);
  const game=createDungeonGame({...journey,dungeon:source,materials:{songs:[],lines}},lines);
  const before=questions(original),after=questions(game.dungeon);
  assert.deepEqual(source,original,'shared course material stays unchanged');
  assert.deepEqual(new Set(after.map(question=>question.correctIndex)),new Set([0,1,2]));
  for(let index=0;index<before.length;index++){
    const prior=before[index],current=after[index];
    assert.equal(current.options[current.correctIndex],prior.options[prior.correctIndex]);
    assert.deepEqual([...current.options].sort(),[...prior.options].sort());
    if(prior.optionLineIds){
      assert.equal(current.optionLineIds[current.correctIndex],prior.optionLineIds[prior.correctIndex]);
      for(let choice=0;choice<3;choice++){
        const oldIndex=prior.options.indexOf(current.options[choice]);
        assert.equal(current.optionLineIds[choice],prior.optionLineIds[oldIndex]);
      }
    }
  }
});
