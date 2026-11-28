'use strict';
const {randomInt}=require('node:crypto');

function shuffle(values,draw){
  for(let index=values.length-1;index>0;index--){
    const other=draw(index+1);
    [values[index],values[other]]=[values[other],values[index]];
  }
  return values;
}

// 每轮课程只排列一次；题目、正确索引和可播放歌词编号必须一起移动。
function arrangeChoices(dungeon,draw=randomInt){
  const questions=[];
  for(const level of dungeon.levels){
    questions.push(level.lesson.check);
    for(const entity of level.entities)if(entity.kind==='note'||entity.kind==='npc')questions.push(entity);
  }
  questions.push(dungeon.final.lesson.check);
  const positions=shuffle(questions.map((_,index)=>index%3),draw);
  questions.forEach((question,index)=>{
    const options=question.options.map((text,optionIndex)=>({text,lineId:question.optionLineIds?.[optionIndex]}));
    const correct=options.splice(question.correctIndex,1)[0];
    shuffle(options,draw);
    options.splice(positions[index],0,correct);
    question.options=options.map(option=>option.text);
    if(question.optionLineIds)question.optionLineIds=options.map(option=>option.lineId);
    question.correctIndex=positions[index];
  });
  return dungeon;
}

module.exports={arrangeChoices};
