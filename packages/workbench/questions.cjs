// Keep answers in the original per-request store. Only change its visible index.
function questions(source) {
  function change(before, after) {
    if (source.split(before).length !== 2)
      throw Error("Question UI changed: " + before);
    source = source.replace(before, () => after);
  }
  change(
    "fe=()=>{let{activePendingProgress:e}=fS(N);e&&te(Math.max(e.questionIndex-1,0))}",
    "fe=target=>{let{activePendingProgress:e}=fS(N);if(e)te(Number.isInteger(target)?target:Math.max(e.questionIndex-1,0))}",
  );
  change(
    "questionIndex:ft,onToggleOption:Me",
    "questionIndex:ft,gpJump:Ie,onToggleOption:Me",
  );
  change(
    "prompt:p,cwd:r,threadRef:i,disabled:f,isResponding:h",
    "prompt:p,gpJump:e.gpJump,cwd:r,threadRef:i,disabled:f,isResponding:h",
  );
  const footer = source.match(
    /c=a\.questionIndex>0\?r\?.{1,750}?previous question`\}\)\}\):null,t\[26\]=r/,
  );
  if (!footer) throw Error("Previous button changed");
  change(footer[0], "c=null,t[26]=r");
  change("children:[le,de,fe]", "children:[de,fe]");
  change(
    "children:x.header}),t[46]",
    "children:gpQuestionText(x.header)}),t[46]",
  );
  change(
    "dir:f1(e.label),children:e.label}),e.description",
    "dir:f1(e.label),children:gpQuestionText(e.label)}),e.description",
  );
  change(
    "dir:f1(e.description),children:e.description",
    "dir:f1(e.description),children:gpQuestionText(e.description)",
  );
  change(
    "onOpenChange:ee,children:[me,ve]",
    "onOpenChange:ee,children:[(0,$.jsx)(GpQuestionBar,{current:c,count:n.questions.length,jump:e.gpJump,disabled:m,children:me}),ve]",
  );
  return (
    'import {QuestionBar as GpQuestionBar,questionText as gpQuestionText} from "./gp-questions.js";\n' +
    source
  );
}
module.exports = { questions };
