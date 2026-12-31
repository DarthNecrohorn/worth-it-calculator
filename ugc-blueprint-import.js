(function(root){
"use strict";
const MAX_BLUEPRINT_CHARS=50000;
const MAX_NODES=3000;
const MAX_DEPTH=12;
const FORBIDDEN_KEYS=new Set(["__proto__","prototype","constructor"]);
const CATEGORIES=new Set(["cars","money","technology","home","other"]);
const INPUT_KEYS=new Set(["key","label","control","min","max","default","step","unit","choices"]);
const GROUP_KEYS=new Set(["key","label","itemLabel","minItems","maxItems","fields"]);
const FIELD_KEYS=new Set(["key","label","min","max","default","step","unit"]);
const RESULT_KEYS=new Set(["key","label","expression","format","currency","unit","prefix","suffix","explanation"]);
const SCENARIO_KEYS=new Set(["key","label","values"]);
const CHOICE_KEYS=new Set(["label","value"]);
const SPEC_KEYS=new Set(["subcategories","inputs","groups","results","scenarios"]);
const MAX_ASSUMPTIONS_CHARS=5000;

function fail(message){throw new Error(message);}
function isObject(value){return value!==null&&typeof value==="object"&&!Array.isArray(value);}
function requireObject(value,label){if(!isObject(value))fail(label+" must be a JSON object.");return value;}
function requireArray(value,label,max){if(!Array.isArray(value))fail(label+" must be a JSON array.");if(value.length>max)fail(label+" exceeds the supported item limit.");return value;}
function requireString(value,label,min,max){
 if(typeof value!=="string")fail(label+" must be text.");
 const result=value.trim();
 if(result.length<min||result.length>max)fail(label+" must contain "+min+"–"+max+" characters.");
 if(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(result))fail(label+" contains unsupported control characters.");
 return result;
}
function requireNumber(value,label){
 if(typeof value!=="number"||!Number.isFinite(value))fail(label+" must be a finite JSON number.");
 return value;
}
function rejectUnknownKeys(value,allowed,label){
 Object.keys(value).forEach(key=>{
  if(FORBIDDEN_KEYS.has(key))fail(label+" contains a forbidden property.");
  if(!allowed.has(key))fail(label+" contains unsupported property \""+key+"\".");
 });
}
function inspectTree(value){
 let nodes=0;
 const visit=(item,depth)=>{
  nodes++;
  if(nodes>MAX_NODES)fail("The blueprint contains too many values.");
  if(depth>MAX_DEPTH)fail("The blueprint is nested too deeply.");
  if(Array.isArray(item)){if(item.length>200)fail("A blueprint list is too large.");item.forEach(child=>visit(child,depth+1));return;}
  if(isObject(item)){
   Object.keys(item).forEach(key=>{
    if(FORBIDDEN_KEYS.has(key))fail("The blueprint contains a forbidden property.");
    visit(item[key],depth+1);
   });
  }
 };
 visit(value,0);
}
function blueprintSlugKey(value,fallback){
 const text=String(value||"").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
 let key=text.replace(/[^a-z0-9_]+/g,"_").replace(/_+/g,"_").replace(/^_+|_+$/g,"");
 if(!key)key=fallback||"value";
 if(!/^[a-z]/.test(key))key="field_"+key;
 return key.slice(0,32).replace(/_+$/g,"")||"value";
}
function blueprintGcd(a,b){a=Math.abs(Math.round(a));b=Math.abs(Math.round(b));while(b){const next=a%b;a=b;b=next;}return a;}
function blueprintAligned(value,min,step){
 if(!(step>0))return false;
 const position=(value-min)/step;
 return Number.isFinite(position)&&Math.abs(position-Math.round(position))<=1e-7;
}
function blueprintDecimalPlaces(value){
 const text=String(Number(value));
 if(/[eE]/.test(text)){const [base,exponent]=text.toLowerCase().split("e");return Math.max(0,Math.min(8,(base.split(".")[1]||"").length-Number(exponent)));}
 return Math.max(0,Math.min(8,(text.split(".")[1]||"").length));
}
function normalizeBlueprintRange(raw,label,notes){
 const has=(key)=>Object.prototype.hasOwnProperty.call(raw,key);
 let min=has("min")?raw.min:undefined,max=has("max")?raw.max:undefined;
 let value=has("default")?raw.default:undefined,step=has("step")?raw.step:undefined;
 if(min!==undefined&&!(typeof min==="number"&&Number.isFinite(min)))return{min,max,default:value,step};
 if(max!==undefined&&!(typeof max==="number"&&Number.isFinite(max)))return{min,max,default:value,step};
 if(value!==undefined&&!(typeof value==="number"&&Number.isFinite(value)))return{min,max,default:value,step};
 if(step!==undefined&&!(typeof step==="number"&&Number.isFinite(step)))return{min,max,default:value,step};
 if(min===undefined){min=typeof value==="number"?Math.min(0,value):0;notes.push(label+": supplied a missing minimum based on the default value.");}
 if(value===undefined){value=min<=0?0:min;notes.push(label+": supplied a missing default value.");}
 if(max===undefined){max=Math.max(100,min+100,value+100);notes.push(label+": supplied a bounded maximum based on the default value.");}
 if(min>max){const old=min;min=max;max=old;notes.push(label+": swapped reversed minimum and maximum values.");}
 if(value<min){min=value;notes.push(label+": expanded the minimum to include its existing default value.");}
 if(value>max){max=value;notes.push(label+": expanded the maximum to include its existing default value.");}
 const precision=Math.max(blueprintDecimalPlaces(min),blueprintDecimalPlaces(max),blueprintDecimalPlaces(value));
 const defaultStep=1/Math.pow(10,precision);
 if(step===undefined){
  step=defaultStep;
  notes.push(label+": supplied a sensible default step because none was provided.");
 }
 if(!(step>0)){
  step=defaultStep;
  notes.push(label+": supplied a positive default step.");
 }
 if(!blueprintAligned(value,min,step)||!blueprintAligned(max,min,step)){
  const scale=Math.pow(10,Math.max(precision,blueprintDecimalPlaces(step)));
  const valueOffset=Math.round((value-min)*scale),maximumOffset=Math.round((max-min)*scale);
  const divisor=blueprintGcd(valueOffset,maximumOffset);
  const originalStepUnits=Math.max(1,Math.round(step*scale));
  let preferredStepUnits=0;
  // Prefer familiar 1/2/5 × 10^n increments no larger than the user's
  // requested step, while preserving the stated minimum, maximum and default.
  for(let magnitude=1;magnitude<=originalStepUnits&&magnitude<=Number.MAX_SAFE_INTEGER;magnitude*=10){
   for(const multiplier of [1,2,5]){
    const candidate=multiplier*magnitude;
    if(candidate<=originalStepUnits&&divisor>0&&divisor%candidate===0){
     preferredStepUnits=Math.max(preferredStepUnits,candidate);
    }
   }
  }
  const commonStep=preferredStepUnits?preferredStepUnits/scale:divisor>0?divisor/scale:defaultStep;
  if(commonStep>0)step=commonStep;
  if(!blueprintAligned(value,min,step)||!blueprintAligned(max,min,step))step=defaultStep;
  notes.push(label+": adjusted the step to "+step+" so the existing minimum, default and maximum stay unchanged and align cleanly.");
 }
 return{min,max,default:value,step};
}
function prepareBlueprintShape(source){
 const raw=requireObject(source,"Blueprint"),notes=[];
 const forbidden=new Set(["__proto__","prototype","constructor"]);
 const rejectForbidden=(value,label)=>{
  if(!isObject(value))return;
  Object.keys(value).forEach(key=>{if(forbidden.has(key))fail(label+" contains a forbidden property.");});
 };
 rejectForbidden(raw,"Blueprint");
 const allowedRoot=new Set(["blueprintVersion","title","name","description","summary","category","primaryCategory","subcategories","assumptions","spec","calculator","inputs","groups","results","outputs","scenarios"]);
 Object.keys(raw).forEach(key=>{if(!allowedRoot.has(key))fail("Blueprint contains unsupported property \""+key+"\".");});
 const rootAlias=(preferred,alias)=>raw[preferred]!==undefined?raw[preferred]:raw[alias];
 const version=raw.blueprintVersion===undefined?1:raw.blueprintVersion;
 if(version===2)return{blueprint:raw,notes};
 if(version!==1)fail("Unsupported blueprint version. Please use blueprintVersion 1 or 2.");
 let title=typeof rootAlias("title","name")==="string"?rootAlias("title","name").trim():"";
 if(title.length<3){title="Imported Calculator";notes.push("Added a generic title because the blueprint did not provide a usable title.");}
 if(title.length>70){title=title.slice(0,70).trim();notes.push("Shortened the calculator title to the supported 70-character limit.");}
 let description=typeof rootAlias("description","summary")==="string"?rootAlias("description","summary").trim():"";
 if(description.length<24){description=title+" calculates results from the supplied inputs. Review formulas and assumptions before saving.";notes.push("Added a neutral description because the blueprint did not provide a usable description.");}
 if(description.length>500){description=description.slice(0,500).trim();notes.push("Shortened the calculator description to the supported 500-character limit.");}
 let category=String(rootAlias("category","primaryCategory")||"").trim().toLowerCase();
 const categoryAliases={car:"cars",automotive:"cars",vehicle:"cars",vehicles:"cars",finance:"money",financial:"money",budget:"money",business:"money",tech:"technology",computing:"technology",house:"home",housing:"home",property:"home",general:"other"};
 category=categoryAliases[category]||category;
 if(!CATEGORIES.has(category)){category="other";notes.push("Set the primary category to Other because the supplied category was missing or unsupported.");}
 let specSource=isObject(raw.spec)?raw.spec:isObject(raw.calculator)?raw.calculator:null;
 if(!specSource){
  specSource={inputs:raw.inputs,groups:raw.groups,results:raw.results||raw.outputs,scenarios:raw.scenarios};
  notes.push("Adapted calculator fields supplied at the blueprint root into the canonical spec object.");
 }
 rejectForbidden(specSource,"spec");
 const allowedSpec=new Set(["subcategories","inputs","fixedInputs","groups","dynamicGroups","results","outputs","scenarios","alternatives"]);
 Object.keys(specSource).forEach(key=>{if(!allowedSpec.has(key))fail("spec contains unsupported property \""+key+"\".");});
 let subcategoriesRaw=raw.subcategories!==undefined?raw.subcategories:specSource.subcategories;
 if(raw.subcategories!==undefined&&specSource.subcategories!==undefined)notes.push("Used root-level subcategories and ignored the duplicate list inside spec.");
 if(!Array.isArray(subcategoriesRaw)){if(subcategoriesRaw!==undefined)notes.push("Removed an invalid subcategory list.");subcategoriesRaw=[];}
 const subcategories=[];
 subcategoriesRaw.slice(0,12).forEach(item=>{
  if(typeof item!=="string"||!item.trim())return;
  const slug=item.trim().toLowerCase().replace(/[^a-z0-9-]+/g,"-").replace(/-+/g,"-").replace(/^-|-$/g,"").slice(0,40);
  if(slug&&!subcategories.includes(slug))subcategories.push(slug);
 });
 if(subcategories.length!==subcategoriesRaw.length)notes.push("Normalized or removed empty and duplicate subcategory labels.");
 let assumptions=[];
 if(raw.assumptions!==undefined){
  if(Array.isArray(raw.assumptions)){
   if(raw.assumptions.length>50)fail("Assumptions can contain at most 50 entries.");
   assumptions=raw.assumptions.filter(item=>typeof item==="string"&&item.trim()).map(item=>item.trim());
   if(assumptions.join("\n").length>MAX_ASSUMPTIONS_CHARS)fail("Assumptions can contain up to 5,000 characters in total.");
  }else notes.push("Removed an invalid assumptions list.");
 }
 const keyAliases=new Map(),ambiguousAliases=new Set(),qualifiedAliases=[];
 const usedKeys=new Set();
 const reserved=new Set(["pi","e","min","max","abs","round","floor","ceil","sqrt","pow","clamp","avg","sum","count","mod","trunc","sign","hypot","log","ln","exp","sin","cos","tan","asin","acos","atan","if","gt","gte","lt","lte","eq","neq","and","or","not"]);
 const rememberAlias=(rawKey,key)=>{
  if(typeof rawKey!=="string")return;
  const alias=rawKey.trim().toLowerCase();
  if(!/^[a-z_][a-z0-9_]*$/.test(alias))return;
  if(ambiguousAliases.has(alias))return;
  if(keyAliases.has(alias)&&keyAliases.get(alias)!==key){keyAliases.delete(alias);ambiguousAliases.add(alias);return;}
  keyAliases.set(alias,key);
 };
 const createKey=(rawKey,label,fallback)=>{
  const original=typeof rawKey==="string"?rawKey.trim():"";
  let base=/^[a-z][a-z0-9_]{0,31}$/.test(original)?original:blueprintSlugKey(original||label,fallback);
  if(reserved.has(base))base=(base+"_value").slice(0,32);
  let key=base,index=2;
  while(usedKeys.has(key)){
   const suffix="_"+index++;
   key=base.slice(0,32-suffix.length)+suffix;
  }
  usedKeys.add(key);
  if(original!==key)notes.push(label+": generated a valid unique variable key ("+key+").");
  rememberAlias(original,key);
  return key;
 };
 const cleanObject=(raw,allowed,label,aliases={})=>{
  rejectForbidden(raw,label);
  const output={};
  Object.keys(raw).forEach(key=>{
   const mapped=aliases[key]||aliases[key.toLowerCase()]||key;
   if(allowed.has(mapped)){
    if(output[mapped]===undefined)output[mapped]=raw[key];
    else notes.push(label+": ignored a duplicate alias for "+mapped+".");
   }else fail(label+" contains unsupported property \""+key+"\".");
  });
  return output;
 };
 const asArray=(value,label,max)=>{
  if(value===undefined||value===null)return[];
  if(!Array.isArray(value)){notes.push("Replaced an invalid "+label.toLowerCase()+" list with an empty list.");return[];}
  if(value.length>max)notes.push("Kept the first "+max+" "+label.toLowerCase()+" within the Manual Builder limit.");
  return value.slice(0,max).filter(isObject);
 };
 const inputAliases={
  variable_key:"key",variableKey:"key",field_key:"key",fieldKey:"key",
  name:"label",displayName:"label",display_name:"label",
  minValue:"min",min_value:"min",minimum:"min",
  maxValue:"max",max_value:"max",maximum:"max",
  defaultValue:"default",default_value:"default",initialValue:"default",initial_value:"default",
  stepSize:"step",step_size:"step",unitLabel:"unit",unit_label:"unit",
  inputType:"control",input_type:"control",type:"control"
 };
 let inputRows=asArray(specSource.inputs!==undefined?specSource.inputs:specSource.fixedInputs,"Inputs",24);
 if(!inputRows.length){inputRows=[{}];notes.push("Added a neutral Base value input because the blueprint did not contain usable fixed inputs. Replace it with the intended input before saving.");}
 const inputs=inputRows.map((raw,index)=>{
  const item=cleanObject(raw,INPUT_KEYS,"Input "+(index+1),inputAliases);
  const label=typeof item.label==="string"&&item.label.trim()?item.label.trim().slice(0,60):"Input "+(index+1);
  if(item.label!==label)notes.push(label+": supplied a fallback or shortened input label.");
  const range=normalizeBlueprintRange(item,label,notes);
  const input={
   key:createKey(item.key,label,"input_"+(index+1)),
   label,...range,
   unit:item.unit===undefined?"":typeof item.unit==="string"?item.unit.trim().slice(0,16):item.unit
  };
  if(typeof input.unit!=="string")notes.push(label+": removed a non-text unit label.");
  if(typeof input.unit!=="string")input.unit="";
  let control=item.control===undefined?"number":String(item.control).toLowerCase();
  if(!["number","slider","select","toggle"].includes(control)){control="number";notes.push(label+": changed an unsupported control to a number field.");}
  if(control!=="number")input.control=control;
  if(control==="toggle"){
   const normalized=range.default>=0.5?1:0;
   input.min=0;input.max=1;input.default=normalized;input.step=1;input.unit="";
   delete input.choices;
   if(range.min!==0||range.max!==1||range.default!==normalized||range.step!==1)notes.push(label+": normalized toggle values to 0 or 1 and removed its unit.");
  }else if(control==="select"){
   const choicesRaw=Array.isArray(item.choices)?item.choices.slice(0,12):[];
   const choices=[],valuesSeen=new Set(),labelsSeen=new Set();
   choicesRaw.forEach((choice,choiceIndex)=>{
    if(!isObject(choice))return;
    const clean=cleanObject(choice,CHOICE_KEYS,"Input choice "+(choiceIndex+1),{name:"label",text:"label"});
    if(typeof clean.value!=="number"||!Number.isFinite(clean.value))return;
    let choiceLabel=typeof clean.label==="string"&&clean.label.trim()?clean.label.trim().slice(0,50):String(clean.value);
    if(valuesSeen.has(clean.value)||labelsSeen.has(choiceLabel.toLowerCase()))fail(label+" dropdown choices must have unique labels and numeric values.");
    valuesSeen.add(clean.value);labelsSeen.add(choiceLabel.toLowerCase());choices.push({label:choiceLabel,value:clean.value});
   });
   if(choices.length<2){
    input.control="number";delete input.choices;
    notes.push(label+": changed an incomplete dropdown into a number field because it had fewer than two valid numeric choices.");
   }else{
    input.choices=choices;
    const values=choices.map(choice=>choice.value),oldDefault=input.default;
    input.min=Math.min(...values);input.max=Math.max(...values);
    if(!choices.some(choice=>choice.value===oldDefault)){
     input.default=choices.reduce((best,choice)=>Math.abs(choice.value-oldDefault)<Math.abs(best.value-oldDefault)?choice:best,choices[0]).value;
     notes.push(label+": selected the closest available dropdown choice as its default.");
    }
    const precision=Math.max(...[input.min,input.max,input.default].map(blueprintDecimalPlaces));
    const scale=Math.pow(10,precision),gcd=blueprintGcd(Math.round((input.default-input.min)*scale),Math.round((input.max-input.min)*scale));
    input.step=gcd>0?gcd/scale:1/scale;
   }
  }else delete input.choices;
  return input;
 });
 const groupAliases={group_key:"key",groupKey:"key",name:"label",item_name:"itemLabel",itemName:"itemLabel",rows_min:"minItems",rowsMin:"minItems",rows_max:"maxItems",rowsMax:"maxItems"};
 const fieldAliases={variable_key:"key",variableKey:"key",field_key:"key",fieldKey:"key",name:"label",minValue:"min",min_value:"min",minimum:"min",maxValue:"max",max_value:"max",maximum:"max",defaultValue:"default",default_value:"default",stepSize:"step",step_size:"step",unitLabel:"unit",unit_label:"unit"};
 const groupRows=asArray(specSource.groups!==undefined?specSource.groups:specSource.dynamicGroups,"Dynamic groups",4);
 const groups=groupRows.map((raw,index)=>{
  const group=cleanObject(raw,GROUP_KEYS,"Dynamic group "+(index+1),groupAliases);
  const groupLabel=typeof group.label==="string"&&group.label.trim()?group.label.trim().slice(0,60):"Dynamic group "+(index+1);
  if(group.label!==groupLabel)notes.push(groupLabel+": supplied a fallback or shortened group label.");
  const originalGroupKey=typeof group.key==="string"?group.key.trim():"";
  const groupKey=createKey(group.key,groupLabel,"group_"+(index+1));
  let fieldRows=asArray(group.fields,"Group fields",6);
  if(!fieldRows.length){fieldRows=[{}];notes.push(groupLabel+": added a neutral Amount field because no usable dynamic fields were supplied.");}
  const fields=fieldRows.map((rawField,fieldIndex)=>{
   const field=cleanObject(rawField,FIELD_KEYS,groupLabel+" field "+(fieldIndex+1),fieldAliases);
   const fieldLabel=typeof field.label==="string"&&field.label.trim()?field.label.trim().slice(0,60):"Field "+(fieldIndex+1);
   const originalFieldKey=typeof field.key==="string"?field.key.trim():"";
   const range=normalizeBlueprintRange(field,groupLabel+" "+fieldLabel,notes);
   const fieldKey=createKey(field.key,fieldLabel,"field_"+(fieldIndex+1));
   if(/^[a-z_][a-z0-9_]*$/i.test(originalGroupKey)&&/^[a-z_][a-z0-9_]*$/i.test(originalFieldKey)){
    const from=originalGroupKey+"."+originalFieldKey,to=groupKey+"."+fieldKey;
    if(!qualifiedAliases.some(alias=>alias.from.toLowerCase()===from.toLowerCase()))qualifiedAliases.push({from,to});
   }
   let unit=field.unit===undefined?"":typeof field.unit==="string"?field.unit.trim().slice(0,16):"";
   if(field.unit!==undefined&&typeof field.unit!=="string")notes.push(groupLabel+" "+fieldLabel+": removed a non-text unit label.");
   return{key:fieldKey,label:fieldLabel,...range,unit};
  });
  let minItems=group.minItems===undefined?1:group.minItems;
  let maxItems=group.maxItems===undefined?10:group.maxItems;
  if(typeof minItems!=="number"||!Number.isInteger(minItems)){minItems=1;notes.push(groupLabel+": supplied a valid minimum row count.");}
  if(typeof maxItems!=="number"||!Number.isInteger(maxItems)){maxItems=10;notes.push(groupLabel+": supplied a valid maximum row count.");}
  const originalMinItems=minItems,originalMaxItems=maxItems;
  minItems=Math.max(1,Math.min(20,minItems));
  maxItems=Math.max(minItems,Math.min(20,maxItems));
  if(minItems!==originalMinItems||maxItems!==originalMaxItems)notes.push(groupLabel+": adjusted the row limits to the supported 1–20 range.");
  if(originalMinItems===0){
   if(fields.some(field=>field.default!==0))fail(groupLabel+" cannot start with zero rows unless every field defaults to zero. The Manual Builder requires at least one row; use a zero-value placeholder row.");
   fields.forEach(field=>{field.min=Math.min(0,field.min);field.max=Math.max(0,field.max);field.default=0;});
   notes.push(groupLabel+": changed minItems from 0 to 1 and created one zero-value placeholder row, as required by the Manual Builder.");
  }
  return{
   key:groupKey,label:groupLabel.length>=2?groupLabel:groupLabel+" group",
   itemLabel:typeof group.itemLabel==="string"&&group.itemLabel.trim()?group.itemLabel.trim().slice(0,40):"Item",
   minItems,maxItems,fields
  };
 });
 const resultAliases={result_key:"key",resultKey:"key",variable_key:"key",variableKey:"key",name:"label",formula:"expression",calculation:"expression",result_unit:"unit",resultUnit:"unit",currency_code:"currency",currencyCode:"currency",displayFormat:"format",display_format:"format"};
 let resultRows=asArray(specSource.results!==undefined?specSource.results:specSource.outputs,"Results",20);
 if(!resultRows.length){
  resultRows=[{key:"calculated_value",label:"Calculated value",expression:inputs[0].key,format:"number"}];
  notes.push("Added a placeholder result with a temporary passthrough formula using the first input because the blueprint contained no usable results. Replace it with the intended calculation before publishing.");
 }
 const results=resultRows.map((raw,index)=>{
  const item=cleanObject(raw,RESULT_KEYS,"Result "+(index+1),resultAliases);
  const label=typeof item.label==="string"&&item.label.trim()?item.label.trim().slice(0,70):"Result "+(index+1);
  const key=createKey(item.key,label,"result_"+(index+1));
  let expression=typeof item.expression==="string"?item.expression.trim():"";
  let usedPlaceholderFormula=false;
  if(!expression){
   expression=inputs[0].key;
   usedPlaceholderFormula=true;
   notes.push(label+": added a temporary passthrough formula using the first input because no formula was supplied. Review and replace it before publishing.");
  }
  let format=usedPlaceholderFormula?"number":typeof item.format==="string"?item.format.toLowerCase():"number";
  if(!["number","currency","percent","unit"].includes(format)){format="number";notes.push(label+": changed an unsupported display format to Number; dimensions will be inferred where possible.");}
  const result={
   key,label,expression,format,
   explanation:typeof item.explanation==="string"&&item.explanation.trim()?item.explanation.trim().slice(0,280):label+" is calculated from the formula and current input values.",
   prefix:typeof item.prefix==="string"?item.prefix.trim().slice(0,16):"",
   suffix:typeof item.suffix==="string"?item.suffix.trim().slice(0,16):""
  };
  if(format==="currency"){
   result.currency=typeof item.currency==="string"?item.currency.trim().toUpperCase():undefined;
  }else if(format==="unit"){
   result.unit=typeof item.unit==="string"?item.unit.trim().slice(0,20):undefined;
  }
  return result;
 });
 const rewriteExpression=expression=>{
  let result=String(expression||"").replace(/[×·]/g,"*").replace(/÷/g,"/").replace(/[−–—]/g,"-");
  qualifiedAliases.forEach(alias=>{
   const escaped=alias.from.replace(/[.*+?^$\{\}()|[\]\\]/g,"\\$&");
   result=result.replace(new RegExp("(^|[^A-Za-z0-9_])"+escaped+"(?=$|[^A-Za-z0-9_])","gi"),"$1"+alias.to);
  });
  const functions=new Set(["min","max","abs","round","floor","ceil","sqrt","pow","clamp","avg","sum","count","mod","trunc","sign","hypot","log","ln","exp","sin","cos","tan","asin","acos","atan","if","gt","gte","lt","lte","eq","neq","and","or","not","pi","e"]);
  result=result.replace(/[A-Za-z_][A-Za-z0-9_]*/g,token=>{
   const lower=token.toLowerCase();
   if(functions.has(lower))return lower;
   return keyAliases.get(lower)||token;
  });
  return result;
 };
 results.forEach(result=>{result.expression=rewriteExpression(result.expression);});
 const rawScenarios=asArray(specSource.scenarios!==undefined?specSource.scenarios:specSource.alternatives,"Scenarios",3);
 const scenarios=rawScenarios.map((raw,index)=>{
  const scenario=cleanObject(raw,SCENARIO_KEYS,"Scenario "+(index+1),{name:"label",inputValues:"values",input_values:"values"});
  const rawValues=isObject(scenario.values)?scenario.values:{};
  const values={};
  Object.keys(rawValues).forEach(rawKey=>{
   const key=keyAliases.get(String(rawKey).toLowerCase())||rawKey;
   const input=inputs.find(item=>item.key===key);
   if(!input){notes.push("Scenario "+(index+1)+": removed an input value that did not match a known input.");return;}
   const value=rawValues[rawKey];
   values[key]=value;
  });
  const scenarioLabel=typeof scenario.label==="string"&&scenario.label.trim()?scenario.label.trim().slice(0,50):"Scenario "+(index+1);
  return{...(typeof scenario.key==="string"?{key:blueprintSlugKey(scenario.key,"scenario_"+(index+1))}:{}),label:scenarioLabel.length>=2?scenarioLabel:"Scenario "+(index+1),values};
 });
 return{
  blueprint:{
   blueprintVersion:1,title,description,category,subcategories,assumptions,
   spec:{inputs,groups,results,scenarios}
  },
  notes
 };
}
function promptCoverageNote(requestText,definition){
 const request=String(requestText||"").trim();
 if(!request)return "";
 if(request.length>5000)fail("The original calculator request can contain up to 5,000 characters.");
 const stop=new Set([
  "the","and","or","but","for","from","with","without","into","onto","than","then","that","this","these","those","their","there","here","what","which","when","where","who","how","why","please","make","create","build","design","calculate","calculates","calculator","calculation","estimate","estimates","compare","compares","comparison","show","shows","using","use","used","based","include","includes","including","should","would","could","will","can","must","need","needs","want","wants","about","across","over","under","between","each","every","per","all","any","some","such","also","both","one","two","three","four","five","first","second","last","new","simple","complete","useful","accurate","data","value","values","input","inputs","result","results","total","overall","average","estimated","estimate",
  "za","i","ili","ali","da","se","je","su","sam","smo","ste","mi","vi","oni","one","ono","ovo","ova","taj","ta","to","koji","koja","koje","koju","kako","kada","gde","zasto","koliko","molim","napravi","napraviti","kreiraj","izracunaj","izracunati","prikazi","pokazi","uporedi","ukljuci","ukljucujuci","koristi","koristiti","moze","treba","zelim","potrebno","svaki","svaka","svako","sve","neki","neka","neko","kao","bez","sa","u","na","od","do","po","pre","posle","tokom","izmedju","kroz","zaista","jedan","jedna","jedno","dva","tri","četiri","pet","novi","nova","novo","ukupan","ukupna","ukupno","prosecan","prosecna","prosecno"
 ]);
 const canonical={
  car:"vehicle",cars:"vehicle",automobile:"vehicle",automobiles:"vehicle",vehicle:"vehicle",vehicles:"vehicle",
  petrol:"fuel",gasoline:"fuel",diesel:"fuel",fuel:"fuel",
  electric:"energy",electricity:"energy",energy:"energy",battery:"battery",batteries:"battery",
  repair:"maintenance",repairs:"maintenance",servicing:"maintenance",service:"maintenance",maintenance:"maintenance",
  expense:"cost",expenses:"cost",spending:"cost",price:"cost",prices:"cost",cost:"cost",
  monthly:"month",months:"month",month:"month",
  annually:"year",annual:"year",yearly:"year",years:"year",year:"year",
  replacing:"replacement",replace:"replacement",replacement:"replacement",
  charging:"charge",charger:"charge",chargingtime:"charge",charge:"charge",
  transferred:"transfer",transferring:"transfer",transmission:"transfer",transfer:"transfer",
  distance:"distance",mileage:"distance",kilometres:"distance",kilometers:"distance",
  speed:"speed",rate:"speed",bandwidth:"speed"
 };
 const tokens=value=>{
  const normal=String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const found=normal.match(/[\p{L}\p{N}]{3,}/gu)||[];
  return found.map(token=>canonical[token]||token).filter(token=>!stop.has(token)&&token.length>=3);
 };
 const spec=definition?.spec||{};
 const corpus=[
  definition?.title,definition?.description,definition?.category,
  ...(Array.isArray(definition?.subcategories)?definition.subcategories:[]),
  ...(Array.isArray(spec.assumptions)?spec.assumptions:[]),
  ...(Array.isArray(spec.inputs)?spec.inputs.flatMap(item=>[item.key,item.label,item.unit]):[]),
  ...(Array.isArray(spec.groups)?spec.groups.flatMap(group=>[group.key,group.label,group.itemLabel,...(group.fields||[]).flatMap(field=>[field.key,field.label,field.unit])]):[]),
  ...(Array.isArray(spec.results)?spec.results.flatMap(item=>[item.key,item.label,item.expression,item.explanation,item.unit,item.currency,item.format]):[]),
  ...(Array.isArray(spec.scenarios)?spec.scenarios.flatMap(item=>[item.key,item.label]):[])
 ].filter(Boolean).join(" ");
 const present=new Set(tokens(corpus));
 const missing=[...new Set(tokens(request))].filter(token=>!present.has(token));
 if(!missing.length)return "";
 const shown=missing.slice(0,8);
 const extra=missing.length>shown.length?" and "+(missing.length-shown.length)+" more":"";
 return "Prompt coverage review: these request keywords were not found in the calculator's title, description, assumptions or input/group/result labels: "+shown.join(", ")+extra+". This local keyword check cannot reliably detect synonyms or prove formula coverage; compare the editable calculator with your original request before saving or publishing.";
}

function isBlueprintIsoDate(value){
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const [year,month,day]=value.split("-").map(Number);
 const date=new Date(Date.UTC(year,month-1,day));
 return date.getUTCFullYear()===year&&date.getUTCMonth()===month-1&&date.getUTCDate()===day;
}
function normalizeTypedV2Blueprint(root,validateSpec,requestText,notes){
 const allowedRoot=new Set(["blueprintVersion","title","description","category","subcategories","assumptions","spec"]);
 rejectUnknownKeys(root,allowedRoot,"Blueprint");
 if(root.blueprintVersion!==2)fail("V2 blueprints must declare blueprintVersion 2.");
 const title=requireString(root.title,"Calculator title",3,70);
 const description=requireString(root.description,"Calculator description",24,500);
 const category=String(root.category||"");
 if(!CATEGORIES.has(category))fail("Choose one supported primary category: cars, money, technology, home or other.");
 const subcategories=root.subcategories===undefined?[]:requireArray(root.subcategories,"Subcategories",12).map((item,index)=>requireString(item,"Subcategory "+(index+1),1,40));
 if(new Set(subcategories).size!==subcategories.length)fail("Subcategories must be unique.");
 const assumptions=root.assumptions===undefined?[]:requireArray(root.assumptions,"Assumptions",50).map((item,index)=>requireString(item,"Assumption "+(index+1),1,MAX_ASSUMPTIONS_CHARS));
 if(assumptions.join("\n").length>MAX_ASSUMPTIONS_CHARS)fail("Assumptions can contain up to 5,000 characters in total.");
 const rawSpec=requireObject(root.spec,"spec");
 rejectUnknownKeys(rawSpec,new Set(["schemaVersion","engineVersion","inputs","groups","results","scenarios"]),"spec");
 if(rawSpec.schemaVersion!==2||rawSpec.engineVersion!==2)fail("A V2 blueprint must declare schemaVersion 2 and engineVersion 2 in spec.");
 const inputsRaw=requireArray(rawSpec.inputs,"Inputs",24);
 if(inputsRaw.length<1)fail("A V2 blueprint needs at least one fixed input.");
 const groupsRaw=rawSpec.groups===undefined?[]:requireArray(rawSpec.groups,"Dynamic groups",4);
 const resultsRaw=requireArray(rawSpec.results,"Results",20);
 if(resultsRaw.length<1)fail("A V2 blueprint needs at least one result.");
 const scenariosRaw=rawSpec.scenarios===undefined?[]:requireArray(rawSpec.scenarios,"Scenarios",3);
 const executionSpec={schemaVersion:2,engineVersion:2,inputs:[],groups:[],results:[],scenarios:[]};
 const allKeys=new Set();
 const registerKey=(value,label)=>{
  const key=requireString(value,label,1,32);
  if(!/^[a-z][a-z0-9_]{0,31}$/.test(key))fail(label+" must be a lowercase identifier beginning with a letter.");
  if(allKeys.has(key))fail(label+" must be unique across the complete blueprint.");
  allKeys.add(key);
  return key;
 };
 const normalizeChoices=(raw,label,valueType)=>{
  const choicesRaw=requireArray(raw,label,12);
  if(choicesRaw.length<2)fail(label+" needs 2–12 choices.");
  const labels=new Set(),values=new Set();
  const choices=choicesRaw.map((entry,index)=>{
   const choice=requireObject(entry,label+" choice "+(index+1));
   rejectUnknownKeys(choice,CHOICE_KEYS,label+" choice "+(index+1));
   const choiceLabel=requireString(choice.label,label+" choice label",1,50);
   const value=valueType==="number"?requireNumber(choice.value,label+" numeric choice value"):requireString(choice.value,label+" enum choice value",1,64);
   const valueKey=String(value);
   if(labels.has(choiceLabel.toLowerCase()))fail(label+" choice labels must be unique.");
   if(values.has(valueKey))fail(label+" choice values must be unique.");
   labels.add(choiceLabel.toLowerCase());values.add(valueKey);
   return{label:choiceLabel,value};
  });
  return choices;
 };
 const normalizeTypedDefinition=(raw,label,kind)=>{
  const item=requireObject(raw,label);
  const allowed=kind==="input"
   ?new Set(["key","label","type","control","min","max","default","step","unit","choices","minDate","maxDate"])
   :new Set(["key","label","type","min","max","default","step","unit","choices","minDate","maxDate"]);
  rejectUnknownKeys(item,allowed,label);
  const key=registerKey(item.key,label+" key");
  const fieldLabel=requireString(item.label,label+" label",1,60);
  const type=item.type;
  if(!["number","boolean","enum","date"].includes(type))fail(label+" must declare type number, boolean, enum or date.");
  const result={key,label:fieldLabel,type};
  if(type==="number"){
   const min=requireNumber(item.min,label+" minimum"),max=requireNumber(item.max,label+" maximum");
   const value=requireNumber(item.default,label+" default"),step=requireNumber(item.step,label+" step");
   if(min>value||value>max||max-min>1e12||step<=0)fail(label+" has invalid numeric minimum, maximum, default or step values.");
   if(!blueprintAligned(value,min,step)||max>min&&!blueprintAligned(max,min,step))fail(label+" default and maximum values must align with its positive step.");
   result.min=min;result.max=max;result.default=value;result.step=step;
   if(typeof item.unit!=="string"||item.unit.length>16)fail(label+" must declare a text unit of up to 16 characters (use an empty string when dimensionless).");
   result.unit=item.unit;
   if(kind==="input"){
    if(!["number","slider","select"].includes(item.control))fail(label+" number inputs must use number, slider or select control.");
    result.control=item.control;
    if(item.control==="select"){
     result.choices=normalizeChoices(item.choices,label+" numeric choices","number");
     const values=result.choices.map(choice=>choice.value);
     if(!values.includes(value)||Math.min(...values)!==min||Math.max(...values)!==max)fail(label+" numeric choices must contain the default and match its minimum and maximum.");
     result.choices.forEach((choice,index)=>{
      if(choice.value<min||choice.value>max||!blueprintAligned(choice.value,min,step))fail(label+" choice "+(index+1)+" is outside the numeric range or step.");
     });
    }else if(item.choices!==undefined)fail(label+" can include choices only with the select control.");
   }else if(item.control!==undefined||item.choices!==undefined)fail(label+" dynamic fields cannot declare input controls or choices.");
   return result;
  }
  if(item.unit!==undefined&&item.unit!=="")fail(label+" non-numeric values cannot declare measurement units.");
  if(type==="boolean"){
   if(typeof item.default!=="boolean")fail(label+" boolean default must be true or false.");
   if(kind==="input"&&item.control!=="toggle")fail(label+" boolean inputs must use the toggle control.");
   if(kind==="field"&&item.control!==undefined)fail(label+" dynamic fields cannot declare a UI control.");
   if(["min","max","step","choices","minDate","maxDate"].some(key=>item[key]!==undefined))fail(label+" boolean values cannot declare numeric ranges, choices or date bounds.");
   result.default=item.default;
   if(kind==="input")result.control="toggle";
   if(item.unit!==undefined)result.unit=item.unit;
   return result;
  }
  if(type==="enum"){
   if(typeof item.default!=="string"||!item.default.trim())fail(label+" enum default must be a non-empty string.");
   if(kind==="input"&&item.control!=="select")fail(label+" enum inputs must use the select control.");
   if(kind==="field"&&item.control!==undefined)fail(label+" dynamic fields cannot declare a UI control.");
   if(["min","max","step","minDate","maxDate"].some(key=>item[key]!==undefined))fail(label+" enum values cannot declare numeric ranges or date bounds.");
   result.default=item.default;
   result.choices=normalizeChoices(item.choices,label+" enum choices","enum");
   if(!result.choices.some(choice=>choice.value===result.default))fail(label+" enum choices must include its default.");
   if(kind==="input")result.control="select";
   if(item.unit!==undefined)result.unit=item.unit;
   return result;
  }
  if(type==="date"){
   if(!isBlueprintIsoDate(item.default))fail(label+" date default must be a real YYYY-MM-DD calendar date.");
   if(kind==="input"&&item.control!=="date")fail(label+" date inputs must use the date control.");
   if(kind==="field"&&item.control!==undefined)fail(label+" dynamic fields cannot declare a UI control.");
   if(["min","max","step","choices"].some(key=>item[key]!==undefined))fail(label+" date values cannot declare numeric ranges or choices.");
   if(item.minDate!==undefined&&!isBlueprintIsoDate(item.minDate))fail(label+" minimum date must be a real YYYY-MM-DD date.");
   if(item.maxDate!==undefined&&!isBlueprintIsoDate(item.maxDate))fail(label+" maximum date must be a real YYYY-MM-DD date.");
   if(item.minDate&&item.maxDate&&item.minDate>item.maxDate)fail(label+" minimum date cannot be later than its maximum date.");
   if(item.minDate&&item.default<item.minDate)fail(label+" default date is earlier than its minimum.");
   if(item.maxDate&&item.default>item.maxDate)fail(label+" default date is later than its maximum.");
   result.default=item.default;
   if(item.minDate!==undefined)result.minDate=item.minDate;
   if(item.maxDate!==undefined)result.maxDate=item.maxDate;
   if(kind==="input")result.control="date";
   if(item.unit!==undefined)result.unit=item.unit;
   return result;
  }
  return result;
 };
 inputsRaw.forEach((raw,index)=>executionSpec.inputs.push(normalizeTypedDefinition(raw,"Input "+(index+1),"input")));
 groupsRaw.forEach((raw,index)=>{
  const label="Dynamic group "+(index+1),group=requireObject(raw,label);
  rejectUnknownKeys(group,GROUP_KEYS,label);
  const key=registerKey(group.key,label+" key");
  const groupLabel=requireString(group.label,label+" label",1,60);
  const itemLabel=group.itemLabel===undefined?"Item":requireString(group.itemLabel,label+" row label",1,40);
  const minItems=group.minItems===undefined?1:requireNumber(group.minItems,label+" minimum rows");
  const maxItems=group.maxItems===undefined?10:requireNumber(group.maxItems,label+" maximum rows");
  if(!Number.isInteger(minItems)||!Number.isInteger(maxItems)||minItems<1||maxItems>20||maxItems<minItems)fail(label+" must allow between 1 and 20 rows.");
  const fieldsRaw=requireArray(group.fields,label+" fields",6);
  if(fieldsRaw.length<1)fail(label+" needs 1–6 typed fields.");
  const fields=fieldsRaw.map((field,index)=>normalizeTypedDefinition(field,label+" field "+(index+1),"field"));
  executionSpec.groups.push({key,label:groupLabel,itemLabel,minItems,maxItems,fields});
 });
 resultsRaw.forEach((raw,index)=>{
  const label="Result "+(index+1),item=requireObject(raw,label);
  rejectUnknownKeys(item,RESULT_KEYS,label);
  const key=registerKey(item.key,label+" key");
  const resultLabel=requireString(item.label,label+" label",1,70);
  const expression=requireString(item.expression,label+" formula",1,500);
  const format=item.format===undefined?"number":item.format;
  if(!["number","currency","percent","unit"].includes(format))fail(label+" has an unsupported result format.");
  const result={key,label:resultLabel,expression,format};
  if(item.explanation!==undefined)result.explanation=requireString(item.explanation,label+" explanation",0,280);
  if(item.prefix!==undefined)result.prefix=requireString(item.prefix,label+" prefix",0,16);
  if(item.suffix!==undefined)result.suffix=requireString(item.suffix,label+" suffix",0,16);
  if(format==="currency"){
   const currency=requireString(item.currency,label+" currency",3,3).toUpperCase();
   if(!/^[A-Z]{3}$/.test(currency))fail(label+" must use a three-letter ISO currency code.");
   result.currency=currency;
  }else if(format==="unit"){
   result.unit=requireString(item.unit,label+" unit",1,20);
  }else if(item.currency!==undefined||item.unit!==undefined)fail(label+" cannot include currency or unit metadata for its selected display format.");
  executionSpec.results.push(result);
 });
 const inputByKey=new Map(executionSpec.inputs.map(item=>[item.key,item]));
 scenariosRaw.forEach((raw,index)=>{
  const label="Scenario "+(index+1),scenario=requireObject(raw,label);
  rejectUnknownKeys(scenario,SCENARIO_KEYS,label);
  const scenarioLabel=requireString(scenario.label,label+" label",2,50);
  const valuesRaw=requireObject(scenario.values,label+" values");
  if(!Object.keys(valuesRaw).length)fail(label+" needs at least one typed input override.");
  const values={};
  Object.keys(valuesRaw).forEach(key=>{
   if(!inputByKey.has(key))fail(label+" references an unknown input: "+key+".");
   const input=inputByKey.get(key),value=valuesRaw[key];
   if(input.type==="number")values[key]=requireNumber(value,label+" value for "+key);
   else if(input.type==="boolean"){
    if(typeof value!=="boolean")fail(label+" value for "+key+" must be true or false.");
    values[key]=value;
   }else if(input.type==="enum"){
    if(typeof value!=="string"||!input.choices.some(choice=>choice.value===value))fail(label+" value for "+key+" must match a declared enum choice.");
    values[key]=value;
   }else{
    if(!isBlueprintIsoDate(value))fail(label+" value for "+key+" must be a real YYYY-MM-DD calendar date.");
    if(input.minDate&&value<input.minDate||input.maxDate&&value>input.maxDate)fail(label+" value for "+key+" is outside its date bounds.");
    values[key]=value;
   }
  });
  executionSpec.scenarios.push({label:scenarioLabel,values});
 });
 if(typeof validateSpec!=="function")fail("The calculator validator is unavailable. Please reload Manual Builder.");
 let validation={errors:[]};
 try{
  const checked=validateSpec(executionSpec);
  validation={errors:Array.isArray(checked?.errors)?checked.errors.map(String):["The typed V2 validator returned an invalid response."]};
 }catch(error){
  validation={errors:["The typed V2 validator could not complete: "+String(error?.message||"unknown validation error.")]};
 }
 const spec={...executionSpec,subcategories,assumptions};
 const definition={title,description,category,spec};
 const originalRequest=typeof requestText==="string"?requestText.trim():"";
 const coverageNote=promptCoverageNote(originalRequest,definition);
 if(coverageNote)notes.unshift(coverageNote);
 if(!validation.errors.length){
  notes.unshift("Typed V2 Quick Check passed: the strict schema, formula types, units and the configured validator's default-value checks passed. Review the imported assumptions and run the local typed test before using the calculator.");
 }else{
  definition.importValidationIssues=validation.errors.slice(0,20);
  definition.importValidationIssueCount=validation.errors.length;
  notes.unshift("Typed V2 blueprint imported as an editable local draft. "+validation.errors.length+" validation item(s) need review. Original formula text and typed values were preserved; V2 Save and Publish remain disabled.");
 }
 if(notes.length)definition.importNotes=notes.slice(0,20);
 return definition;
}

function normalizeBlueprint(source,validateSpec,requestText){
 const prepared=prepareBlueprintShape(source);
 source=prepared.blueprint;
 const compatibilityNotes=prepared.notes.slice();
 const rootValue=requireObject(source,"Blueprint");
 rejectUnknownKeys(rootValue,new Set(["blueprintVersion","title","description","category","subcategories","spec","assumptions"]),"Blueprint");
 if(rootValue.blueprintVersion===2)return normalizeTypedV2Blueprint(rootValue,validateSpec,requestText,compatibilityNotes);
 if(rootValue.blueprintVersion!==1)fail("Unsupported blueprint version. Please use blueprintVersion 1 or 2.");
 const title=requireString(rootValue.title,"Calculator title",3,70);
 let description=requireString(rootValue.description,"Calculator description",24,500);
 const category=String(rootValue.category||"");
 if(!CATEGORIES.has(category))fail("Choose one supported primary category: cars, money, technology, home or other.");
 const specSource=requireObject(rootValue.spec,"spec");
 rejectUnknownKeys(specSource,SPEC_KEYS,"spec");
 const rawSubcategories=Object.prototype.hasOwnProperty.call(rootValue,"subcategories")
  ?rootValue.subcategories:(specSource.subcategories||[]);
 if(Object.prototype.hasOwnProperty.call(rootValue,"subcategories")&&Object.prototype.hasOwnProperty.call(specSource,"subcategories"))fail("Choose one subcategories location: the blueprint root or spec, not both.");
 const subcategories=requireArray(rawSubcategories,"Subcategories",12).map((item,index)=>requireString(item,"Subcategory "+(index+1),1,40));
 if(new Set(subcategories).size!==subcategories.length)fail("Subcategories must be unique.");
 const rawInputs=requireArray(specSource.inputs,"Inputs",24);
 if(!rawInputs.length)fail("Add at least one input.");
 const inputs=rawInputs.map((raw,index)=>{
  const label="Input "+(index+1),item=requireObject(raw,label);
  rejectUnknownKeys(item,INPUT_KEYS,label);
  const normalized={
   key:requireString(item.key,label+" variable key",1,32),
   label:requireString(item.label,label+" label",1,60),
   min:requireNumber(item.min,label+" minimum"),
   max:requireNumber(item.max,label+" maximum"),
   default:requireNumber(item.default,label+" default"),
   step:requireNumber(item.step,label+" step"),
   unit:item.unit===undefined?"":requireString(item.unit,label+" unit",0,16)
  };
  const control=item.control===undefined?"number":item.control;
  if(!["number","slider","select","toggle"].includes(control))fail(label+" uses an unsupported control type.");
  if(control!=="number")normalized.control=control;
  if(control==="select"){
   const choices=requireArray(item.choices,label+" choices",12);
   if(choices.length<2)fail(label+" needs 2–12 dropdown choices.");
   normalized.choices=choices.map((rawChoice,choiceIndex)=>{
    const choice=requireObject(rawChoice,label+" choice "+(choiceIndex+1));
    rejectUnknownKeys(choice,CHOICE_KEYS,label+" choice "+(choiceIndex+1));
    return{label:requireString(choice.label,label+" choice label",1,50),value:requireNumber(choice.value,label+" choice value")};
   });
   if(new Set(normalized.choices.map(choice=>choice.label.toLowerCase())).size!==choices.length
    ||new Set(normalized.choices.map(choice=>choice.value)).size!==choices.length)fail(label+" dropdown choices must have unique labels and numeric values.");
   const choiceValues=normalized.choices.map(choice=>choice.value);
   if(normalized.min!==Math.min(...choiceValues)||normalized.max!==Math.max(...choiceValues)
    ||!normalized.choices.some(choice=>choice.value===normalized.default))fail(label+" minimum, maximum and default must match its dropdown choices.");
  }else if(item.choices!==undefined)fail(label+" can only include choices when its control type is select.");
  if(control==="toggle"&&(normalized.min!==0||normalized.max!==1||normalized.step!==1||![0,1].includes(normalized.default)))fail(label+" toggle values must use min 0, max 1, step 1 and default 0 or 1.");
  return normalized;
 });
 const rawGroups=specSource.groups===undefined?[]:requireArray(specSource.groups,"Dynamic groups",4);
 const groups=rawGroups.map((raw,index)=>{
  const label="Dynamic group "+(index+1),group=requireObject(raw,label);
  rejectUnknownKeys(group,GROUP_KEYS,label);
  const fieldsRaw=requireArray(group.fields,label+" fields",6);
  if(!fieldsRaw.length)fail(label+" needs at least one field.");
  const fields=fieldsRaw.map((rawField,fieldIndex)=>{
   const fieldLabel=label+" field "+(fieldIndex+1),field=requireObject(rawField,fieldLabel);
   rejectUnknownKeys(field,FIELD_KEYS,fieldLabel);
   return{
    key:requireString(field.key,fieldLabel+" key",1,32),
    label:requireString(field.label,fieldLabel+" label",1,60),
    min:requireNumber(field.min,fieldLabel+" minimum"),
    max:requireNumber(field.max,fieldLabel+" maximum"),
    default:requireNumber(field.default,fieldLabel+" default"),
    step:requireNumber(field.step,fieldLabel+" step"),
    unit:field.unit===undefined?"":requireString(field.unit,fieldLabel+" unit",0,16)
   };
  });
  let minItems=group.minItems===undefined?1:requireNumber(group.minItems,label+" minimum rows");
  if(minItems===0){
   if(!fields.every(field=>field.default===0))fail(label+" cannot start with zero rows unless every field defaults to zero. The Manual Builder requires at least one row; use a zero-value placeholder row.");
   minItems=1;
   compatibilityNotes.push(label+": changed minItems from 0 to 1 because the Manual Builder requires one row. Its default values are all zero, so the placeholder does not change the calculation.");
  }
  return{
   key:requireString(group.key,label+" key",1,32),
   label:requireString(group.label,label+" label",2,60),
   itemLabel:group.itemLabel===undefined?"Item":requireString(group.itemLabel,label+" row label",1,40),
   minItems,
   maxItems:group.maxItems===undefined?10:requireNumber(group.maxItems,label+" maximum rows"),
   fields
  };
 });
 const rawResults=requireArray(specSource.results,"Results",20);
 if(!rawResults.length)fail("Add at least one result.");
 const results=rawResults.map((raw,index)=>{
  const label="Result "+(index+1),item=requireObject(raw,label);
  rejectUnknownKeys(item,RESULT_KEYS,label);
  const format=item.format===undefined?"number":item.format;
  if(!["number","currency","percent","unit"].includes(format))fail(label+" uses an unsupported display format.");
  const normalized={
   key:item.key===undefined||item.key===""?"":requireString(item.key,label+" variable key",1,32),
   label:requireString(item.label,label+" label",1,70),
   expression:requireString(item.expression,label+" formula",1,500),
   format,
   explanation:item.explanation===undefined?"":requireString(item.explanation,label+" explanation",0,280),
   prefix:item.prefix===undefined?"":requireString(item.prefix,label+" prefix",0,16),
   suffix:item.suffix===undefined?"":requireString(item.suffix,label+" suffix",0,16)
  };
  if(format==="currency"){
   const currency=typeof item.currency==="string"?item.currency.trim().toUpperCase():"";
   normalized.currency=/^[A-Z]{3}$/.test(currency)?currency:"";
   if(!normalized.currency){
    if(typeof validateSpec?.repairBlueprintSpec!=="function")fail(label+" must specify an explicit three-letter currency code.");
    compatibilityNotes.push(label+": currency will be inferred from the formula's dimensions because its code was missing or invalid.");
   }
   if(item.unit!==undefined)compatibilityNotes.push(label+": removed redundant unit metadata from a currency result.");
  }else if(format==="unit"){
   normalized.unit=typeof item.unit==="string"?item.unit.trim().slice(0,20):"";
   if(!normalized.unit&&typeof validateSpec?.repairBlueprintSpec!=="function")fail(label+" must specify a result unit.");
   if(!normalized.unit)compatibilityNotes.push(label+": result unit will be inferred from the formula's dimensions.");
   if(item.currency!==undefined)compatibilityNotes.push(label+": removed redundant currency metadata from a unit result.");
  }else if(item.currency!==undefined||item.unit!==undefined){
   compatibilityNotes.push(label+": removed currency or unit metadata that does not apply to its selected display format.");
  }
  return normalized;
 });

 // Apply narrow, semantics-preserving compatibility fixes for common external-AI output.
 // These do not bypass the shared formula/unit/boundary validator.
 const inputReference=(expression,key)=>{
  if(!/^[a-z][a-z0-9_]{0,31}$/i.test(String(key)))return false;
  return new RegExp("(^|[^a-z0-9_])"+String(key)+"(?=$|[^a-z0-9_])","i").test(String(expression||""));
 };
 const referencedCurrency=(expression,priorIndex)=>{
  for(const input of inputs){
   if(inputReference(expression,input.key)&&/^[A-Z]{3}$/.test(input.unit||""))return input.unit;
  }
  for(const result of results.slice(0,priorIndex)){
   if(result.key&&inputReference(expression,result.key)&&result.format==="currency")return result.currency;
  }
  return "";
 };
 // A target-coverage month count used only as a multiplier is dimensionless.
 inputs.forEach(input=>{
  const unit=String(input.unit||"").trim().toLowerCase();
  const semantic=(String(input.key)+" "+String(input.label)).toLowerCase();
  if(!["month","months"].includes(unit)||!/(emergency|coverage)/.test(semantic))return;
  const uses=results.filter(result=>inputReference(result.expression,input.key));
  const isOnlyScalarMultiplier=uses.length>0&&uses.every(result=>{
   const expression=String(result.expression||"");
   const key=String(input.key);
   const guardsRemoved=expression.replace(new RegExp("(?:gt|gte|lt|lte|eq|neq)\\(\\s*"+key+"\\s*,\\s*(?:0|0\\.0+)\\s*\\)","gi"),"");
   const occurrences=(guardsRemoved.match(new RegExp("(^|[^a-z0-9_])"+key+"(?=$|[^a-z0-9_])","gi"))||[]).length;
   const multiplied=new RegExp("(?:\\b"+key+"\\s*\\*|\\*\\s*"+key+"\\b)","i").test(guardsRemoved);
   const divided=new RegExp("/\\s*"+key+"\\b","i").test(guardsRemoved);
   return occurrences===1&&multiplied&&!divided;
  });
  if(isOnlyScalarMultiplier){
   input.unit="";
   compatibilityNotes.push(input.label+": treated as a unitless multiplier because it scales a monthly EUR amount; the selected value still represents the number of months of coverage.");
  }
 });
 // A currency amount divided by a duration is a rate only when that
 // duration dimension is still present in the final expression. If a matching
 // duration is multiplied later (e.g. EUR / budget_month_days * projection_days),
 // the time dimension cancels and the final result remains currency.
 const timeUnitKind=unit=>{
  const value=String(unit||"").trim().toLowerCase();
  return ["month","months","day","days","week","weeks","year","years","hour","hours"].includes(value)?"time":"";
 };
 const isMultipliedReference=(expression,key)=>
  new RegExp("(?:\\b"+String(key)+"\\s*\\*|\\*\\s*"+String(key)+"\\b)","i").test(expression);
 results.forEach((result,index)=>{
  if(result.format!=="currency")return;
  const expression=String(result.expression||"");
  const denominator=inputs.find(input=>timeUnitKind(input.unit)
   &&new RegExp("/\\s*"+String(input.key)+"\\b","i").test(expression));
  if(!denominator)return;
  const currency=referencedCurrency(expression,index);
  if(!currency)return;
  const finalDimensionCancels=timeUnitKind(denominator.unit)&&inputs.some(input=>
   input.key!==denominator.key&&timeUnitKind(input.unit)===timeUnitKind(denominator.unit)
   &&isMultipliedReference(expression,input.key));
  if(finalDimensionCancels)return;
  const timeUnit=String(denominator.unit).trim().toLowerCase();
  const canonicalTime=({month:"month",months:"month",day:"day",days:"day",week:"week",weeks:"week",year:"year",years:"year",hour:"hour",hours:"hour"})[timeUnit];
  if(!canonicalTime)return;
  result.format="unit";
  result.unit=currency+"/"+canonicalTime;
  delete result.currency;
  compatibilityNotes.push(result.label+": changed the display from currency to "+result.unit+" because the formula divides a currency amount by a duration and retains that rate dimension.");
 });
 // Replace a hard-coded 30-day monthly divisor with an explicit duration input.
 const hardCodedPeriod=/([a-z][a-z0-9_]*)\s*\/\s*30(?:\.0+)?\s*\*\s*([a-z][a-z0-9_]*)/i;
 const needsBudgetPeriod=results.some(result=>{
  const match=String(result.expression||"").match(hardCodedPeriod);
  if(!match)return false;
  const numeratorIsCurrency=Boolean(referencedCurrency(match[1],results.indexOf(result)));
  const projectionInput=inputs.find(input=>input.key===match[2]&&["day","days"].includes(String(input.unit||"").trim().toLowerCase()));
  return numeratorIsCurrency&&Boolean(projectionInput);
 });
 if(needsBudgetPeriod){
  let budgetDays=inputs.find(input=>input.key==="budget_month_days");
  if(!budgetDays){
   if(inputs.length>=24)fail("A projection comparison uses a hard-coded 30-day period, but there is no room for the required budget_month_days input. Add it manually (days, 28–31, default 30) and retry.");
   budgetDays={key:"budget_month_days",label:"Days in the monthly budget period",control:"number",min:28,max:31,default:30,step:1,unit:"days"};
   inputs.push(budgetDays);
  }else if(!["day","days"].includes(String(budgetDays.unit||"").trim().toLowerCase())){
   fail("The budget_month_days input must use the days unit.");
  }
  results.forEach(result=>{
   const expression=String(result.expression||"");
   if(!hardCodedPeriod.test(expression))return;
   result.expression=expression.replace(hardCodedPeriod,"$1 / budget_month_days * $2");
  });
  compatibilityNotes.push("Added budget_month_days (28–31 days, default 30) and replaced hard-coded 30-day monthly prorating so projected and planned spending use matching EUR dimensions over the same period.");
 }
 const rawScenarios=specSource.scenarios===undefined?[]:requireArray(specSource.scenarios,"Scenarios",3);
 const inputKeys=new Set(inputs.map(item=>item.key));
 const scenarios=rawScenarios.map((raw,index)=>{
  const label="Scenario "+(index+1),scenario=requireObject(raw,label);
  rejectUnknownKeys(scenario,SCENARIO_KEYS,label);
  const rawValues=isObject(scenario.values)?scenario.values:{};
  if(!isObject(scenario.values))compatibilityNotes.push(label+": created an empty scenario value map because the supplied values were missing or invalid.");
  const values={};
  Object.keys(rawValues).forEach(key=>{
   if(!inputKeys.has(key)){compatibilityNotes.push(label+": removed an unknown input value ("+key+").");return;}
   const input=inputs.find(item=>item.key===key);
   let value=requireNumber(rawValues[key],label+" value for "+key);
   const original=value;
   value=Math.max(input.min,Math.min(input.max,value));
   if(input.control==="toggle")value=value>=0.5?1:0;
   else if(input.control==="select"&&Array.isArray(input.choices)){
    value=input.choices.reduce((best,choice)=>Math.abs(choice.value-value)<Math.abs(best.value-value)?choice:best,input.choices[0]).value;
   }else{
    const position=(value-input.min)/input.step;
    if(Math.abs(position-Math.round(position))>1e-7){
     value=input.min+Math.round(position)*input.step;
     value=Math.max(input.min,Math.min(input.max,value));
    }
   }
   if(value!==original)compatibilityNotes.push(label+": adjusted "+key+" to a valid in-range value aligned with its input control.");
   values[key]=value;
  });
  let scenarioLabel=typeof scenario.label==="string"&&scenario.label.trim()?scenario.label.trim().slice(0,50):"Scenario "+(index+1);
  if(scenarioLabel.length<2)scenarioLabel="Scenario "+(index+1);
  return{
   ...(typeof scenario.key==="string"&&/^[a-z][a-z0-9_]{0,31}$/.test(scenario.key)?{key:scenario.key}:{}),
   label:scenarioLabel,
   values
  };
 });
 let assumptions=[];
 if(rootValue.assumptions!==undefined){
  assumptions=requireArray(rootValue.assumptions,"Assumptions",50).map((item,index)=>requireString(item,"Assumption "+(index+1),1,MAX_ASSUMPTIONS_CHARS));
  if(assumptions.join("\n").length>MAX_ASSUMPTIONS_CHARS)fail("Assumptions can contain up to 5,000 characters in total.");
 }
 let spec={subcategories,inputs,groups,results,scenarios,assumptions};
 if(typeof validateSpec!=="function")fail("The calculator validator is unavailable. Please reload Manual Builder.");
 let validation={errors:[]};
 // Run a bounded, deterministic quick-fix loop with the shared Manual Builder validator.
 for(let attempt=0;attempt<3;attempt++){
  const before=JSON.stringify(spec);
  if(typeof validateSpec.repairBlueprintSpec==="function"){
   const repaired=validateSpec.repairBlueprintSpec(spec);
   if(repaired&&isObject(repaired.spec))spec=repaired.spec;
   if(Array.isArray(repaired?.notes))repaired.notes.forEach(note=>{
    if(typeof note==="string"&&note&&!compatibilityNotes.includes(note))compatibilityNotes.push(note);
   });
  }
  try{
   const checked=validateSpec(spec);
   validation={errors:Array.isArray(checked?.errors)?checked.errors:[]};
  }catch(error){
   validation={errors:["The shared calculator validator could not complete: "+String(error?.message||"unknown validation error.")]};
  }
  if(!validation.errors.length||JSON.stringify(spec)===before)break;
 }
 if(!validation.errors.length){
  compatibilityNotes.unshift("Quick Fix self-test passed: formulas were evaluated with default inputs, declared scenarios, fixed-input boundary combinations, and dynamic-group field and row-count boundaries. All tested results were finite and passed the shared formula and unit checks.");
 }
 const definition={title,description,category,spec};
 const coverageNote=promptCoverageNote(requestText,definition);
 if(coverageNote)compatibilityNotes.unshift(coverageNote);
 if(validation.errors.length){
  definition.importValidationIssues=validation.errors.slice(0,20);
  definition.importValidationIssueCount=validation.errors.length;
  compatibilityNotes.unshift("Quick Fix prepared an editable draft. "+validation.errors.length+" validation item(s) still need review before this calculator can be saved or published. Original formula text is preserved wherever no safe repair could be inferred.");
 }
 if(compatibilityNotes.length)definition.importNotes=compatibilityNotes.slice(0,20);
 return definition;
}

function repairCopiedJsonArtifacts(source){
 return source
  .replace(/&#x20;|&#32;|&nbsp;/gi," ")
  .replace(/\\[ \t]*\r?\n/g,"\n")
  .replace(/\\\*/g,"*");
}
function jsonSyntaxFailure(error,source){
 const message=String(error?.message||"Invalid JSON syntax.");
 const match=message.match(/position\s+(\d+)/i);
 if(match){
  const position=Math.max(0,Math.min(source.length,Number(match[1])));
  const before=source.slice(0,position);
  const line=before.split("\n").length;
  const column=position-(before.lastIndexOf("\n")+1)+1;
  fail("Could not read JSON at line "+line+", column "+column+". "+message+" Paste only the JSON object, without surrounding instructions.");
 }
 fail("Could not read JSON. "+message+" Paste only the JSON object, without surrounding instructions.");
}
function extractSingleJsonPayload(source){
 // Repair escaped newline artifacts only when they are part of an outer Markdown fence.
 const escapedOpening=source.match(/^[ \t]*\x60{3}[ \t]*([a-z0-9_-]*)\\n/i);
 if(escapedOpening){
  const language=String(escapedOpening[1]||"").toLowerCase();
  if(language&&language!=="json")fail("The calculator blueprint code block must be labelled json or have no language label.");
  source=source.replace(/\\n/,"\n");
  source=source.replace(/\\n(?=[ \t]*\x60{3}[ \t]*$)/,"\n");
 }
 const lines=source.split(/\r?\n/);
 const markers=[];
 lines.forEach((line,index)=>{
  const match=line.match(/^[ \t]*\x60{3}[ \t]*([a-z0-9_-]*)[ \t]*$/i);
  if(match)markers.push({index,language:String(match[1]||"").toLowerCase()});
 });
 if(markers.length>2)fail("More than one code block was found. Keep only the single calculator JSON object.");
 let candidateLines=lines;
 if(markers.length===2){
  const [opening,closing]=markers;
  if(opening.index>=closing.index)fail("The JSON code fence is incomplete. Paste one opening and one closing fence.");
  if(opening.language&&opening.language!=="json")fail("The calculator blueprint code block must be labelled json or have no language label.");
  if(closing.language)fail("The closing JSON code fence must contain only three backticks.");
  candidateLines=lines.slice(opening.index+1,closing.index);
 }else if(markers.length===1){
  const marker=markers[0];
  const firstContent=lines.findIndex(line=>line.trim());
  let lastContent=lines.length-1;
  while(lastContent>=0&&!lines[lastContent].trim())lastContent--;
  if(marker.index===firstContent){
   if(marker.language&&marker.language!=="json")fail("The calculator blueprint code block must be labelled json or have no language label.");
   candidateLines=lines.slice(marker.index+1);
  }else if(marker.index===lastContent&&!marker.language){
   candidateLines=lines.slice(0,marker.index);
  }else{
   fail("A stray code-fence marker was found inside the pasted text. Keep code fences only around the complete JSON object.");
  }
 }
 const payload=candidateLines.join("\n").trim();
 // Some assistants return one raw JSON object with a short introduction or closing sentence.
 // Extract only when there is exactly one balanced top-level object; never guess between candidates.
 let depth=0,start=-1,inString=false,escaped=false;
 const candidates=[];
 for(let index=0;index<payload.length;index++){
  const character=payload[index];
  if(inString){
   if(escaped){escaped=false;continue;}
   if(character==="\\"){escaped=true;continue;}
   if(character==='"')inString=false;
   continue;
  }
  if(character==='"'){inString=true;continue;}
  if(character==="{"){
   if(depth===0)start=index;
   depth++;
  }else if(character==="}"&&depth>0){
   depth--;
   if(depth===0&&start>=0){candidates.push(payload.slice(start,index+1));start=-1;}
  }
 }
 if(candidates.length>1)fail("More than one JSON object was found. Paste only the single calculator blueprint.");
 if(candidates.length===1)return candidates[0];
 return payload;
}
function parseBlueprint(text,validateSpec,requestText){
 if(typeof text!=="string"||!text.trim())fail("Paste a JSON blueprint first.");
 if(text.length>MAX_BLUEPRINT_CHARS)fail("The blueprint is too large. Maximum size is 50 KB.");
 const withoutBom=text.replace(/^\uFEFF/,"").trim();
 let source=extractSingleJsonPayload(withoutBom);
 let parsed;
 try{
  parsed=JSON.parse(source);
 }catch(firstError){
  const repaired=repairCopiedJsonArtifacts(source);
  if(repaired!==source){
   try{
    parsed=JSON.parse(repaired);
    source=repaired;
   }catch(secondError){
    jsonSyntaxFailure(secondError,repaired);
   }
  }else{
   jsonSyntaxFailure(firstError,source);
  }
 }
 inspectTree(parsed);
 const originalRequest=typeof requestText==="string"?requestText.trim():"";
 if(originalRequest.length>5000)fail("The original calculator request can contain up to 5,000 characters.");
 return normalizeBlueprint(parsed,validateSpec,originalRequest);
}
function buildTypedV2Prompt(){
 return [
  "You are producing a data-only, safe CalcaInfo Calculator Engine V2 blueprint.",
  "Return exactly one valid JSON object with no Markdown fences, headings, comments, or explanatory text before or after it. Use ordinary JSON syntax, finite JSON numbers, and no trailing commas.",
  "The root must use blueprintVersion 2 and contain only these keys: blueprintVersion, title, description, category, subcategories, assumptions, spec.",
  JSON.stringify({
   blueprintVersion:2,
   title:"Calculator title",
   description:"Explain what the calculator measures and its key assumptions in at least 24 characters.",
   category:"other",
   subcategories:["general-comparison"],
   assumptions:["State important assumptions, exclusions and limitations as plain text."],
   spec:{
    schemaVersion:2,engineVersion:2,
    inputs:[
     {key:"amount",label:"Amount",type:"number",control:"number",min:0,max:1000,default:100,step:1,unit:"EUR"},
     {key:"enabled",label:"Enabled",type:"boolean",control:"toggle",default:true},
     {key:"plan",label:"Plan",type:"enum",control:"select",default:"basic",choices:[{label:"Basic",value:"basic"},{label:"Pro",value:"pro"}]},
     {key:"start_date",label:"Start date",type:"date",control:"date",default:"2026-01-01"}
    ],
    groups:[],
    results:[{key:"total",label:"Total",expression:"if(enabled, amount, 0)",format:"currency",currency:"EUR",explanation:"Explain the numeric result."}],
    scenarios:[{label:"Alternative",values:{enabled:false,plan:"basic"}}]
   }
  },null,2),
  "The spec object contains only schemaVersion, engineVersion, inputs, groups, results and scenarios. It must declare schemaVersion 2 and engineVersion 2 exactly. The top-level blueprintVersion must be 2. Do not mix V1 and V2 schemas.",
  "Limits: title 3–70 characters; description 24–500 characters; subcategories 1–3 unique IDs from the selected primary category; assumptions up to 50 text entries and 5,000 characters total; 1–24 inputs; up to 4 groups; 1–20 results; up to 3 scenarios; formula text up to 500 characters.",
  "Use unique lowercase variable keys matching ^[a-z][a-z0-9_]{0,31}$ across all inputs, group names, group fields and results. Never use reserved function names as keys. Every fixed input and every dynamic group field must be referenced by at least one result formula, including values used only inside a condition.",
  "Every input has key, label, type and control. Supported types are number, boolean, enum and date. Number inputs use control number, slider or select and require finite min, max, default, positive step and a unit string (use an empty string for dimensionless). Require min <= default <= max; default and maximum must align with step. A numeric select uses 2–12 unique label/value choices, min/max equal the extreme values, and default equal one choice.",
  "Boolean inputs use type boolean, control toggle and a true/false default. They must not have numeric range, unit, choice or date-bound properties.",
  "Enum inputs use type enum, control select, a non-empty string default, and 2–12 choices with unique labels and unique non-empty string values. The default must exactly match a declared choice. Do not use numeric enum values.",
  "Date inputs use type date, control date and a real calendar date in YYYY-MM-DD format. Optional minDate and maxDate use the same format and must contain the default date. Do not add time, timezone, timestamp, numeric ranges or units.",
  "Groups use only key, label, itemLabel, minItems, maxItems and fields. Each group must have 1–20 rows and 1–6 fields. Each field uses a typed definition: number fields require finite min/max/default/positive step and an explicit unit string; boolean fields require a strict true/false default; enum fields require a string default and 2–12 declared choices; date fields require a real YYYY-MM-DD default. Group fields do not declare UI controls. Non-numeric fields must not declare numeric units or ranges.",
  "Scenarios use only label and values. Each scenario must override at least one existing fixed input. Preserve primitive types exactly: number as JSON number, boolean as JSON true/false, enum as one declared string choice, and date as a real YYYY-MM-DD string within any declared date bounds. Scenarios do not override dynamic group rows or result values.",
  "Results use only key, label, expression, format, currency, unit, prefix, suffix and explanation. Use 1–20 results. Every result must be a finite numeric expression; boolean, enum and date values may be used in conditions and intermediate expressions but never as a final result. Results run top to bottom and can reference inputs, dynamic group fields and only earlier result keys. Currency results must declare a three-letter ISO currency code; unit results must declare the exact resulting unit; do not add currency/unit fields to unrelated formats.",
  "V2 formulas are declarative only. Supported operators are +, -, *, /, ^, parentheses and unary signs. Supported numeric functions include min, max, abs, round, floor, ceil, sqrt, pow, clamp, avg, sum, count, mod, trunc, sign, hypot, log, ln, exp, sin, cos, tan, asin, acos and atan. Use ordinary * for multiplication.",
  "Typed logic and comparison functions: if, gt, gte, lt, lte, eq, neq, and, or, not. if() requires a boolean condition and matching result branch types. Comparisons never coerce booleans, enum values, dates or numeric strings. Enum string literals must match the declared choices exactly. Ordered comparisons support compatible numbers or calendar dates.",
  "Calendar functions: date_diff_days, add_days, add_months, days_in_month, calendar_year, calendar_month and weekday. Dates are calendar-only values with no timezone or instant semantics. add_days/add_months offsets must be whole numbers when written as constants; dynamic offsets must use the matching day/days or month/months unit.",
  "Dynamic group aggregations: sum(group.field), avg(group.field), min(group.field), max(group.field), count(group), sum_if(value_expression, boolean_predicate) and count_if(boolean_predicate). sum_if/count_if must reference fields from exactly one group, and sum_if's value and predicate must refer to the same group. Do not mix group references.",
  "Unit algebra is strict. Addition/subtraction and comparisons require compatible units. Multiplication multiplies dimensions; division divides them. Numeric constants do not inherit units through multiplication or division. Currency codes are not interchangeable. Unknown unit atoms are opaque and must match exactly. Never invent conversions or exchange rates.",
  "Use finite bounded defaults and guard all divisions whose denominator may be zero. Do not rely on hidden constants for market prices, rates or exchange rates. State conservative assumptions and exclusions explicitly.",
  "Security: never return JavaScript, Python, SQL, HTML, CSS, callbacks, URLs, network instructions, files, scripts, loops, recursion, arbitrary code, custom functions or external-service instructions. Only the supported declarative schema and formula grammar are allowed.",
  "Before returning, validate every type, primitive, key, choice, bound, date, scenario and formula reference. Confirm formulas are statically type-safe, units match outputs, dependencies point backwards, and every default input/group combination produces finite numeric results.",
  "Follow the user's actual request, not the example above. Preserve all supported requirements and do not silently omit important features. Do not invent prices, live data, external sources, conversion rates or guarantees. If a requested capability cannot be represented, implement the supported parts and state the limitation in assumptions."
 ].join("\n\n")+"\n\nUSER'S ACTUAL CALCULATOR REQUEST:\n";
}

function buildPrompt(version){
 if(Number(version)===2)return buildTypedV2Prompt();
 return [
  "You are designing a data-only calculator blueprint for CalcaInfo Manual Builder.",
  "GOAL: Turn the user's actual calculator request into a complete, correct and useful calculator. The subject may be any domain. These instructions define the output format and safety limits; they do not prescribe a calculator topic.",
  "Return exactly one valid JSON object. Prefer raw JSON with no Markdown fences, headings, explanations, comments, or text before or after it. If your interface requires a code block, use exactly one JSON code block containing only the JSON object.",
  "Use ordinary JSON syntax. Do not HTML-encode spaces or characters (never write &#x20;), add backslash line continuations, add trailing commas, or escape the multiplication operator. In formula strings use the plain asterisk character.",
  "Never return JavaScript, Python, HTML, CSS, scripts, URLs, file references, network instructions, callbacks, loops, arbitrary functions, executable code or instructions to run code.",
  "Use blueprintVersion 1 and exactly this root structure. Keep subcategories and assumptions at the root; do not duplicate them inside spec:",
  JSON.stringify({blueprintVersion:1,title:"Calculator title",description:"Explain what the calculator measures and its main assumptions in at least 24 characters.",category:"other",subcategories:[],assumptions:["State important assumptions as plain text."],spec:{inputs:[{key:"base_value",label:"Base value",control:"number",min:0,max:1000,default:30,step:1,unit:""}],groups:[],results:[{key:"calculated_value",label:"Calculated value",expression:"base_value",format:"number",explanation:"Explain this result in plain language."}],scenarios:[]}},null,2),
  "Allowed root keys only: blueprintVersion, title, description, category, subcategories, assumptions, spec. Allowed categories: cars, money, technology, home, other. Use concise lowercase plain-text subcategory keys that describe the actual requested subject.",
  "The spec object contains only inputs, groups, results and scenarios. Do not add any other spec properties.",
  "Input fields only: key, label, control, min, max, default, step, unit, choices. control may be number, slider, select or toggle; when omitted it defaults to number. Use finite numeric values. Require min <= default <= max and step > 0. For every number or slider input, both (default - min) / step and (max - min) / step must be whole numbers. Use sensible, realistic and bounded ranges.",
  "Give every input, group, group-field and result variable key a unique lowercase name beginning with a letter and containing only lowercase letters, digits and underscores. Keys must be unique across the entire blueprint, not merely within one object.",
  "For select inputs, choices must contain 2–12 entries with unique text labels and unique numeric values. min and max must exactly equal the smallest and largest choice values, and default must equal one of the choice values. For toggle inputs use min 0, max 1, step 1, and default 0 or 1. Include choices only for select inputs.",
  "UNIT SYSTEM: Unit handling uses dimensional algebra. Currency codes such as EUR, USD and RSD are currency dimensions; days, weeks, months, years and hours are time dimensions; items, units, people and packs are count dimensions. Common supported physical units include km, miles, m, cm, mm, m², ft², L, m³, mL, kg, g, tonnes, B, KB, MB, GB, TB, PB, kWh, MWh, MJ, W and kW. Common supported compound units include L/100 km, km/h, m/s, m²/pack, GB/hour, GB/device, kWh/day and kWh/month. Currency rates such as EUR/day, EUR/month, EUR/hour, EUR/km, EUR/L, EUR/kWh, EUR/kg and EUR/unit are dimensionally understood when their denominator is supported.",
  "Do not invent compound-unit syntax and assume the validator can decompose it. A custom unit not recognised by the unit system is treated as an opaque standalone unit; do not combine it with other physical or currency dimensions. Prefer supported base units and calculate with them. Use consistent unit spelling and case, especially for currency codes and symbols.",
  "Multiplication multiplies dimensions and division divides dimensions. For example EUR / days produces EUR/day; EUR/month multiplied by months produces EUR. A unitless scalar multiplier or divisor must have an empty unit. If a value genuinely represents a duration, distance, mass, volume, energy or count, give it the corresponding supported unit and carry that dimension through the formula.",
  "For monetary usage pricing, never hide a currency-per-operation rate only inside a bare numeric formula constant. Add an editable numeric input for each rate, with an explicit compound unit such as USD/request or USD/read; give the corresponding usage totals matching request/read units so multiplication cancels to the selected currency. Preserve the supplied rate values as the input defaults. Apply the same rule to physical usage rates such as GB/hour or GB/device: represent them as editable unit-bearing inputs, not hidden decimal constants. If a select choice label explicitly states a numeric rate (for example, 3 GB/hour), use that rate as the numeric choice value when the formula multiplies the select input directly; do not use an unrelated ordinal tier number.",
  "If a required price/rate is genuinely unspecified, do not invent a market price or exchange rate: add an editable rate input with a neutral 0 default and explicitly mark it as not configured in its label and assumptions/explanation. If the prompt supplies a numeric price/rate, preserve its exact value as the input default.",
  "A result with format currency must evaluate to exactly the selected currency dimension, such as EUR or USD. A result with format percent must be dimensionless. A result with format unit must use a unit whose dimensions match the formula exactly. Never label EUR/day, EUR/month, EUR/km or EUR*month as format currency with currency EUR. Never mix currencies or invent exchange rates.",
  "Addition and subtraction require matching units; numeric constants may inherit the other operand's unit only in addition, subtraction and comparisons. Multiplication and division do not make constants inherit units. Comparisons require compatible units. if() requires a dimensionless condition and its result branches must have matching units.",
  "There is no automatic conversion between currencies or unit scales. Do not assume months, years, days, kilometres and miles are numerically interchangeable. Use matching units on both sides of a calculation wherever possible. When conversion is essential, include the correct explicit numerical conversion and explain the assumption.",
  "Keep rates and totals separate. Do not add EUR/month directly to EUR/year. Convert each rate to a total over its matching duration first, then add totals of the same currency. For a rate result, use the exact derived unit, e.g. EUR/day for money divided by days or EUR/month for money divided by months.",
  "Dynamic group fields only: key, label, min, max, default, step, unit. A group only has key, label, itemLabel, minItems, maxItems, fields. Use 0–4 groups, 1–20 rows per group, and 1–6 numeric fields per group. The Manual Builder requires minItems from 1 through maxItems; NEVER use minItems 0. For an optional list, use one placeholder row with all numeric defaults set to 0. maxItems must be 1–20. All group field keys must be unique across the entire blueprint.",
  "Group formulas may use sum(group.field), avg(group.field), min(group.field), max(group.field), and count(group), only with an existing group and field. In addition, sum() may aggregate a per-row arithmetic expression that references fields from one and the same existing group, for example sum(devices.data_per_device * devices.device_count). Every row expression must be finite and dimensionally valid. Do not place a whole group or fields from multiple groups inside one sum().",
  "Result fields only: key, label, expression, format, currency, unit, prefix, suffix, explanation. Use 1–20 results. Results are evaluated from top to bottom: each formula may reference inputs, valid dynamic group fields, and only earlier result keys. Result keys must be unique. format is number, currency, percent or unit. Include currency only for currency results and unit only for unit results. Keep explanations plain text and no longer than 280 characters.",
  "Scenario fields only: optional key, label, values. Use up to 3 scenarios. values must map existing input keys to finite numeric values within each input's minimum and maximum. For select inputs, use one of the declared choice values; for toggles, use 0 or 1. Do not put result or group keys in scenario values. Scenarios may change fixed inputs only; do not imply that they modify dynamic group rows.",
  "Formula grammar only: arithmetic + - * / ^, parentheses, pi, e, and functions min, max, abs, round, floor, ceil, sqrt, pow, clamp, avg, sum, count, mod, trunc, sign, hypot, log, ln, exp, sin, cos, tan, asin, acos, atan, if, gt, gte, lt, lte, eq, neq, and, or, not. Use the plain asterisk for multiplication.",
  "Guard every division whose denominator can be zero, for example if(gt(denominator,0),numerator/denominator,0). if() evaluates only its selected result branch. Keep every calculation finite at realistic values and at input boundaries.",
  "Limits: title 3–70 characters; description 24–500 characters; assumptions optional as a root array of plain-text strings, at most 50 entries and 5,000 characters total; at most 24 fixed inputs, 4 dynamic groups and 20 results.",
  "Before returning, check every field against the allowed schema; all keys are unique; every reference exists; result dependencies point only backwards; inputs and group fields have valid ranges and step alignment; scenarios are in range; every formula uses only supported syntax; formula dimensions match result formats; no denominator can unexpectedly be zero; and formulas produce finite numbers at defaults and tested minimum/maximum boundaries.",
  "REQUEST-SPECIFIC DESIGN: Follow the user's actual calculator request supplied with these instructions or in the surrounding conversation. It may describe any subject, level of complexity, audience or use case. Do not assume the example calculator above is the requested subject. Do not apply topic-specific keys, groups, formulas, inputs, scenarios or requirements from another calculator. Preserve the requested functionality as fully as the supported schema allows.",
  "Use the user's prompt as the source of calculator requirements, and this blueprint contract as the output and safety format. If details are missing but a safe calculation can still be designed, make conservative assumptions and list them in assumptions. Ask for clarification only when a missing detail makes a correct calculation impossible. Never invent data sources, live data, external connections, medical or financial guarantees, conversion rates or unsupported capabilities.",
  "If part of the requested calculator cannot be represented by the allowed fields or formula grammar, implement the supported parts and state the limitation transparently in assumptions. Do not silently omit an important requested feature.",
  "PROVIDER-NEUTRAL REQUIREMENT: These same rules apply to ChatGPT, Gemini, Claude, DeepSeek and any other AI assistant. Do not substitute another schema, add provider-specific fields or claim that the importer can execute code. Return one complete blueprint in the canonical version-1 format."
 ].join("\n\n")+"\n\nUSER'S ACTUAL CALCULATOR REQUEST:\n(If user does not enter the prompt, then AI must give a random calculator prompt that follows the rules above)\n\n";
}

root.WorthItBlueprintImport=Object.freeze({parseBlueprint,buildPrompt,MAX_BLUEPRINT_CHARS,MAX_ASSUMPTIONS_CHARS});
})(typeof window!=="undefined"?window:globalThis);
