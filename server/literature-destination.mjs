import {randomUUID} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat,realpath,link,copyFile,unlink} from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const execute=promisify(execFile);
const picker=`use scripting additions
on run argv
  try
    set chosen to choose file name with prompt (item 2 of argv) default name (item 1 of argv)
    return POSIX path of chosen
  on error number -128
    return ""
  end try
end run`;

const windowsPicker=Buffer.from(`$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$dlg=New-Object System.Windows.Forms.SaveFileDialog
try {
  $dlg.FileName=$env:PDF_ANIMATOR_PICK_NAME
  $dlg.Title=$env:PDF_ANIMATOR_PICK_TITLE
  $dlg.Filter=if ($dlg.FileName -match '[.]mov$') {'QuickTime (*.mov)|*.mov'} else {'MP4 (*.mp4)|*.mp4'}
  $dlg.AddExtension=$true
  if ($dlg.ShowDialog() -eq [Windows.Forms.DialogResult]::OK) { [Console]::Write($dlg.FileName) }
} finally { $dlg.Dispose() }`,'utf16le').toString('base64');

export async function chooseNativeLiteratureDestination(filename,locale,signal){
 if(!['darwin','win32'].includes(process.platform))throw Error('请在 macOS 或 Windows 本地工作台使用系统保存对话框。');
 const label=({en:'Choose where to save the exported video',zh:'选择视频导出位置','zh-CN':'选择视频导出位置',ja:'動画の保存先を選択',de:'Speicherort für das Video wählen',fr:'Choisir l’emplacement de la vidéo',es:'Elegir dónde guardar el vídeo'})[locale]||'Choose where to save the exported video';
 try{
  const {stdout}=process.platform==='win32'?await execute(path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoLogo','-NoProfile','-STA','-NonInteractive','-EncodedCommand',windowsPicker],{windowsHide:true,env:{...process.env,PDF_ANIMATOR_PICK_NAME:filename,PDF_ANIMATOR_PICK_TITLE:label},encoding:'utf8',timeout:600000,maxBuffer:32768,signal}):await execute('/usr/bin/osascript',['-e',picker,'--',filename,label],{timeout:600000,maxBuffer:32768,signal});
  return stdout.replace(/\r?\n$/,'')||null;
 }catch{throw Error('未能打开系统保存对话框，请重试。');}
}

export async function inspectLiteratureDestination(selected,ext){
 const suffix=path.extname(selected);
 if(!path.isAbsolute(selected)||selected.endsWith(path.sep)||(suffix&&suffix.toLowerCase()!=='.'+ext)||/[\x00-\x1f\x7f]/.test(selected))throw Error(`请选择有效的 .${ext} 文件名。`);
 const parent=await realpath(path.dirname(selected)).catch(()=>{throw Error('所选文件夹不可访问，请重新选择。');});
 const file=path.join(parent,path.basename(selected)+(suffix?'':'.'+ext));
 const {dev,ino}=await lstat(parent);
 await requireVacant(file);
 return {file,parent,dev,ino};
}

async function requireVacant(file){
 try{await lstat(file);}catch(e){if(e.code==='ENOENT')return;throw e;}
 throw Error('目标文件已存在。请选择新文件名，原文件不会被覆盖。');
}

export async function publishLiteratureDestination(source,destination,hash,expected){
 const {file,parent,dev,ino}=destination;
 const stat=await lstat(parent);
 if(!stat.isDirectory()||stat.dev!==dev||stat.ino!==ino)throw Error('导出位置已经变更。');
 await requireVacant(file);
 const temp=path.join(parent,'.literature-export-'+randomUUID()+'.tmp');
 try{
  await copyFile(source,temp,constants.COPYFILE_EXCL);
  if(await hash(temp)!==expected)throw Error('导出写入校验失败。');
  try{await link(temp,file);}
  catch(e){
   if(!['ENOTSUP','EOPNOTSUPP','EPERM','ENOSYS'].includes(e.code))throw e;
   await copyFile(temp,file,constants.COPYFILE_EXCL);
  }
  if(await hash(file)!==expected)throw Error('已选位置的成片读回不符。');
  return file;
 }finally{await unlink(temp).catch(()=>{});}
}
