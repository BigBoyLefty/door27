// Run with Node to make a single file that can travel without adjacent scripts.
const {readFileSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const read=name=>readFileSync(join(__dirname,name),'utf8');
const html=read('index.html').replace(/<script src="\.\/(door27|viewer)\.js"><\/script>/g, (_,name) =>
  '<script>\n'+read(name+'.js')+'\n</script>');
writeFileSync(join(__dirname,'Door27.html'),html);
