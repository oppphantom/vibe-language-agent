'use strict';
const {handle}=require('../backend/server');

module.exports=async function handler(req,res){
  return handle(req,res,{publicMode:true});
};
