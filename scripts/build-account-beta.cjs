const fs=require('node:fs'),path=require('node:path');
fs.mkdirSync('dist/account',{recursive:true});
fs.copyFileSync('index.html','dist/index.html');
for(const file of fs.readdirSync('account'))if(file.endsWith('.js'))fs.copyFileSync(path.join('account',file),path.join('dist/account',file));
fs.cpSync('scenarios','dist/scenarios',{recursive:true});
fs.cpSync('account/references','dist/account/references',{recursive:true});
for(const dir of ['reports','stand'])if(fs.existsSync(dir))fs.cpSync(dir,path.join('dist',dir),{recursive:true});
console.log('Static Account Intelligence build: dist/ (index.html + account/*.js)');
