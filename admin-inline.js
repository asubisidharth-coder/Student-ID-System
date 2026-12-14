
const SUPABASE_URL="https://gpbueqbyqpubrcfuaaoi.supabase.co";
const SUPABASE_KEY="sb_publishable_V3IYVO0Zk1QqufVS_QNKDw_y6eE13IN";
let registrationRequestsCache=[],db=null,studentsCache=[],currentQr=null,adminUser=null,adminProfile=null,studentPhotoPath=null;const ADMIN_NOTIFY="asubisidharth@gmail.com";
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function publicPhoto(path){return path?db.storage.from("student-photos").getPublicUrl(path).data.publicUrl:""}async function uploadPhoto(file,ownerId){if(!file)return null;if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>5242880)throw Error("Choose JPG, PNG or WebP up to 5 MB.");const path=`${ownerId}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;const {error}=await db.storage.from("student-photos").upload(path,file,{contentType:file.type});if(error)throw error;return path}async function notify(event_type,details={}){try{await db.functions.invoke("studentid-email",{body:{event_type,details,admin_email:ADMIN_NOTIFY}})}catch(e){console.warn(e.message)}}function msg(t,err=false){
 const old=$("adminFeedback");if(old)old.remove();
 const el=document.createElement("div");el.id="adminFeedback";el.className="admin-feedback"+(err?" err":"");
 el.setAttribute("role","status");el.setAttribute("aria-live","polite");
 el.innerHTML=`<span class="admin-feedback-icon" aria-hidden="true">${err?"×":"✓"}</span><div><b>${esc(err?"Something needs attention":"Success")}</b><small>${esc(t)}</small></div>`;
 document.body.appendChild(el);clearTimeout(window.__adminFeedbackTimer);
 window.__adminFeedbackTimer=setTimeout(()=>el.remove(),3200);
}
$("acceptTerms").onclick=()=>{if(!$("termsOk").checked){alert("Please confirm the administrator notice.");return}$("terms").classList.add("hidden");$("loginPanel").classList.remove("hidden")};
const withAdminTimeout=(promise,label,ms=12000)=>Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(new Error(label+" timed out. Check your internet connection and Supabase project status.")),ms))]);
let supabaseLoadPromise=null;
async function ensureSupabaseClient(){
 if(db?.auth)return db;
 if(!window.supabase?.createClient){
  if(!supabaseLoadPromise){
   supabaseLoadPromise=(async()=>{
    const sources=["https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2","https://unpkg.com/@supabase/supabase-js@2"];
    for(const src of sources){
     try{await new Promise((resolve,reject)=>{const script=document.createElement("script");script.src=src;script.onload=resolve;script.onerror=()=>reject(new Error("Could not load Supabase client library"));document.head.appendChild(script)});if(window.supabase?.createClient)return; }catch(e){}
    }
    throw new Error("Supabase client library could not be loaded. Check your internet connection or allow cdn.jsdelivr.net.");
   })().finally(()=>{supabaseLoadPromise=null});
  }
  await supabaseLoadPromise;
 }
 if(!window.supabase?.createClient)throw new Error("Supabase client library is unavailable.");
 db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
 return db;
}
async function start(){try{await ensureSupabaseClient();const {data:{session},error}=await withAdminTimeout(db.auth.getSession(),"Supabase session check",12000);if(error)throw error;if(session)await loadApp()}catch(err){$("loginMsg").textContent=err.message||"Could not connect to StudentID. Refresh and try again."}}
$("adminLogin").onsubmit=async e=>{e.preventDefault();const btn=$("adminLogin").querySelector('button[type="submit"]');if(btn)btn.disabled=true;$("loginMsg").textContent="Connecting securely…";try{await ensureSupabaseClient();const {error}=await withAdminTimeout(db.auth.signInWithPassword({email:$("adminEmail").value.trim(),password:$("adminPassword").value}),"Sign-in request",15000);if(error)throw error;$("loginMsg").textContent="Verifying administrator access…";await loadApp()}catch(err){$("loginMsg").textContent=err.message||"Sign-in failed. Please try again."}finally{if(btn)btn.disabled=false}};
async function loadApp(){const {data:{user}}=await withAdminTimeout(db.auth.getUser(),"User verification",12000);if(!user)throw new Error("Your session could not be verified. Please sign in again.");adminUser=user;let {data:p,error}=await withAdminTimeout(db.from("profiles").select("role,email").eq("id",user.id).maybeSingle(),"Administrator profile lookup",12000);if(error)throw error;if(!p){await db.auth.signOut();throw new Error("No profile exists for this login. Contact the project administrator.")}if(p.role!=="admin"&&user.email?.toLowerCase()==="admin@studentid.com"){const {error:bootErr}=await withAdminTimeout(db.rpc("bootstrap_first_admin"),"First-admin setup",12000);if(bootErr)throw bootErr;const again=await withAdminTimeout(db.from("profiles").select("role,email").eq("id",user.id).single(),"Administrator role refresh",12000);p=again.data}
if(p?.role!=="admin"){await db.auth.signOut();throw new Error("This account does not have administrator permissions.")}const ap=await withAdminTimeout(db.from("profiles").select("*").eq("id",user.id).single(),"Administrator settings lookup",12000);if(ap.error)throw ap.error;adminProfile=ap.data||{email:user.email};$("adminChipName").textContent=adminProfile.full_name||user.email;$("adminChipAvatar").innerHTML=adminProfile.photo_url?`<img src="${publicPhoto(adminProfile.photo_url)}" style="width:34px;height:34px;border-radius:50%;object-fit:cover">`:"🛡️";$("adminChip").classList.remove("hidden");$("terms").classList.add("hidden");$("loginPanel").classList.add("hidden");$("app").classList.remove("hidden");showAdminPage(location.hash.slice(1)||"overview",false);$("adminSettingsName").textContent=adminProfile.full_name||"Administrator";$("adminSettingsEmail").textContent=adminProfile.email||user.email;$("adminSettingsAvatar").innerHTML=adminProfile.photo_url?`<img src="${publicPhoto(adminProfile.photo_url)}" alt="">`:"🛡️";showAdminWelcome();$("loginMsg").textContent="";Promise.allSettled([refreshAll(),Promise.resolve().then(()=>renderAdminDrawer()),loadCampusTools()]).then(results=>{results.forEach((r)=>{if(r.status==="rejected")console.error("Admin background load failed:",r.reason)})})}
async function refreshAll(){
 const overview=document.getElementById("overview");
 if(overview){overview.style.setProperty("display","block","important");overview.style.setProperty("visibility","visible","important");}
 const results=await Promise.allSettled([loadStudents(),loadRequests()]);
 const failures=results.filter(x=>x.status==="rejected");
 if(db&&adminUser){try{await loadAdminAnalytics()}catch(err){console.error("Analytics rendering failed:",err);msg("Student records loaded, but some dashboard charts could not be rendered: "+(err.message||err),true)}}
 if(failures.length){const reason=failures.map(x=>x.reason?.message||String(x.reason)).join(" · ");msg("Some dashboard data could not be loaded: "+reason,true)}
}
async function loadStudents(){const [a,b,c]=await Promise.all([db.from("profiles").select("*").eq("role","student").order("created_at",{ascending:false}),db.from("student_invites").select("*").is("claimed_by",null).order("created_at",{ascending:false}),db.from("student_registration_requests").select("*").order("created_at",{ascending:false})]);if(a.error||b.error||c.error){const reason=a.error?.message||b.error?.message||c.error?.message||"Unknown data error";msg("Could not load student records: "+reason,true);["totalCount","completeCount","activeCount","inactiveCount","inviteCount"].forEach(id=>{const el=$(id);if(el)el.textContent="—"});const rows=$("studentRows");if(rows)rows.innerHTML=`<div class="notice">Student records could not be loaded. ${esc(reason)}</div>`;return}const profiles=a.data||[],invites=(b.data||[]).map(i=>({...i,id:"invite:"+i.id,invite_id:i.id,invite_pending:true}));registrationRequestsCache=c.data||[];studentsCache=[...profiles,...invites];$("totalCount").textContent=profiles.length+invites.length;$("completeCount").textContent=profiles.filter(s=>s.profile_completed).length;$("activeCount").textContent=profiles.filter(s=>s.status==="active").length;$("inactiveCount").textContent=profiles.filter(s=>s.status!=="active").length;$("inviteCount").textContent=invites.length;const colleges=[...new Set(profiles.map(s=>s.college_name).filter(Boolean))].sort();const cf=$("collegeFilter"),old=cf.value;cf.innerHTML='<option value="">All colleges</option>'+colleges.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join("");cf.value=colleges.includes(old)?old:"";renderStudents();renderInvitations()}
function renderInvitations(){
 const invites=studentsCache.filter(s=>s.invite_pending);
 const count=$("navInvitesCount");if(count)count.textContent=invites.length;
 const pill=$("invitePagePill");if(pill)pill.textContent=`${invites.length} pending`;
 const list=$("pendingInviteList");
 if(list)list.innerHTML=invites.length?invites.map(s=>`<article class="request"><div class="section-heading"><div><b>${esc(s.full_name||"Awaiting student registration")}</b><p class="small muted">${esc(s.student_id||"No register number")} · ${esc(s.college_name||"College not provided")}</p></div><span class="badge pending">Pending</span></div><p class="small">${esc(s.email||"")}</p><p class="small muted">${esc(s.course||"Course not specified")} · ${esc(s.department||"Department not specified")}</p><div class="actions"><button class="btn secondary" onclick="editStudent('${s.id}')">Edit invitation</button><button class="btn danger" onclick="cancelInvite('${s.invite_id}')">Cancel invitation</button></div></article>`).join(''):'<div class="notice">There are no pending invitations. Use “Invite student” to create one.</div>';
 const pendingRequests=registrationRequestsCache.filter(r=>r.status==='pending');
 const requestPill=$("registrationRequestPill");if(requestPill)requestPill.textContent=`${pendingRequests.length} pending`;
 const requestList=$("studentRegistrationRequestList");
 if(requestList)requestList.innerHTML=pendingRequests.length?pendingRequests.map(r=>`<article class="request"><div class="section-heading"><div><b>New student registration</b><p class="small muted">${esc(r.email)}</p></div><span class="badge pending">Awaiting approval</span></div><p class="small muted">Requested: ${r.created_at?new Date(r.created_at).toLocaleString():"Date unavailable"}</p><div class="actions"><button class="btn" onclick="reviewStudentRegistration('${r.id}','approved')">✓ Approve registration</button><button class="btn danger" onclick="reviewStudentRegistration('${r.id}','rejected')">Reject</button></div></article>`).join(''):'<div class="notice">There are no pending student registration requests.</div>';
}
window.reviewStudentRegistration=async(id,decision)=>{const label=decision==='approved'?'approve this student registration':'reject this student registration';if(!confirm('Are you sure you want to '+label+'?'))return;const {error}=await db.rpc('admin_review_student_registration_request',{p_request_id:id,p_decision:decision});if(error){msg(error.message,true);return}msg(decision==='approved'?'Student registration approved. The student can now sign in and complete their profile.':'Student registration rejected.');await refreshAll()};

function renderStudents(){
 const q=$("search").value.toLowerCase(),status=$("studentStatusFilter").value,college=$("collegeFilter").value;
 const rows=studentsCache.filter(s=>{
  const match=[s.full_name,s.email,s.student_id,s.college_name,s.department,s.course].join(" ").toLowerCase().includes(q);
  const statusMatch=!status||(status==="invite"?s.invite_pending:status==="incomplete"?!s.invite_pending&&!s.profile_completed:!s.invite_pending&&s.status===status);
  return match&&statusMatch&&(!college||s.college_name===college)
 });
 $("studentRows").innerHTML=rows.length?rows.map(s=>{
  const pending=!!s.invite_pending, active=s.status==="active";
  const name=s.full_name||"Awaiting student registration";
  const statusChip=pending?'<span class="badge pending">Invitation pending</span>':`<span class="badge ${active?"":"off"}">${active?"ID Active":"ID Deactivated"}</span>`;
  const photo=s.photo_url?`<img class="student-card-photo" src="${esc(publicPhoto(s.photo_url))}" alt="${esc(name)}" loading="lazy">`:'<div class="student-card-photo student-fallback">♙</div>';
  const details=pending
   ? `<div class="student-detail"><small>Email</small><b>${esc(s.email||"—")}</b></div><div class="student-detail"><small>Register number</small><b>${esc(s.student_id||"—")}</b></div><div class="student-detail"><small>College</small><b>${esc(s.college_name||"Not assigned")}</b></div>`
   : `<div class="student-detail"><small>Register number</small><b>${esc(s.student_id||"—")}</b></div><div class="student-detail"><small>Email / Contact</small><b>${esc(s.email||"—")}</b><span>${esc(s.phone||"")}</span></div><div class="student-detail"><small>College</small><b>${esc(s.college_name||"—")}</b></div><div class="student-detail"><small>Course / Department</small><b>${esc(s.course||"—")}</b><span>${esc(s.department||"")}</span></div><div class="student-detail"><small>Year of study</small><b>${esc(s.year_of_study||"—")}</b></div><div class="student-detail"><small>Profile</small><b>${s.profile_completed?"Completed":"Incomplete"}</b></div>`;
  const buttons=pending
   ? `<button class="btn secondary" onclick="editStudent('${s.id}')">Edit invitation</button><button class="btn danger" onclick="studentConfirm(this,'cancelInvite','${s.invite_id}')">Cancel invitation</button>`
   : `<button class="btn secondary" onclick="editStudent('${s.id}')">Edit</button><button class="btn secondary" onclick="showQr('${s.id}')" ${!s.qr_token?"disabled":""}>View QR</button><button class="btn ${active?"danger":"good"}" onclick="studentConfirm(this,'toggleStatus','${esc(s.student_id)}','${esc(s.status)}')">${active?"Deactivate ID":"Activate ID"}</button><button class="btn danger" onclick="studentConfirm(this,'deleteStudent','${s.id}')">Delete record</button>`;
  return `<article class="student-record-card">
   <div class="student-card-main">${photo}<div class="student-card-identity"><div class="student-card-title"><div><h3>${esc(name)}</h3><p>${esc(s.course||"Student account")} · ${esc(s.department||"")}</p></div>${statusChip}</div><div class="student-card-details">${details}</div></div></div>
   <div class="student-card-actions"><div class="student-action-buttons">${buttons}</div><div class="student-confirm" aria-live="polite"></div></div>
  </article>`;
 }).join(""):'<div class="empty-state">No matching student records or pending invitations.</div>';
}
$("search").oninput=renderStudents;$("studentStatusFilter").onchange=renderStudents;$("collegeFilter").onchange=renderStudents;$("refresh").onclick=async()=>{await refreshAll();await loadCampusTools()};const newStudentButton=$("newStudent");if(newStudentButton)newStudentButton.onclick=()=>openStudentForm();$("newStudentInline").onclick=()=>openStudentForm();$("invitePageBtn").onclick=()=>openStudentForm();
$("exportStudents").onclick=exportStudentReport;
function openStudentForm(s={}){$("studentForm").reset();$("studentId").value=s.id||"";$("formTitle").textContent=s.id?(s.invite_pending?"Edit student invitation":"Edit student record"):"Invite a student";$("fullName").value=s.full_name||"";$("registerNo").value=s.student_id||"";$("studentEmail").value=s.email||"";$("studentEmail").disabled=!!s.id&&!s.invite_pending;$("phone").value=s.phone||"";$("collegeName").value=s.college_name||"";$("department").value=s.department||"";$("course").value=s.course||"";$("year").value=s.year_of_study||"";$("dob").value=s.date_of_birth||"";$("gender").value=s.gender||"";studentPhotoPath=s.photo_url||null;$("photoFile").value="";$("deleteStudentPhoto").dataset.deleted="0";$("address").value=s.address||"";$("studentModal").classList.remove("hidden")}
$("cancelStudent").onclick=()=>$("studentModal").classList.add("hidden");$("deleteStudentPhoto").onclick=()=>{$("deleteStudentPhoto").dataset.deleted="1";studentPhotoPath=null;msg("Current photo will be removed when you save.")};
$("studentForm").onsubmit=async e=>{e.preventDefault();const rawId=$("studentId").value;const payload={full_name:$("fullName").value.trim()||null,student_id:$("registerNo").value.trim(),email:$("studentEmail").value.trim().toLowerCase(),phone:$("phone").value.trim()||null,college_name:$("collegeName").value.trim(),department:$("department").value.trim()||null,course:$("course").value.trim()||null,year_of_study:$("year").value.trim()||null,date_of_birth:$("dob").value||null,gender:$("gender").value||null,photo_url:studentPhotoPath,address:$("address").value.trim()||null};let result;try{if($("photoFile").files[0])payload.photo_url=await uploadPhoto($("photoFile").files[0],rawId&&!rawId.startsWith("invite:")?rawId:(rawId?studentsCache.find(x=>x.id===rawId)?.claimed_by||adminUser.id:adminUser.id));if($("deleteStudentPhoto").dataset.deleted==="1")payload.photo_url=null}catch(err){msg(err.message,true);return}
if(!rawId||rawId.startsWith("invite:")){const table=rawId?"student_invites":"student_invites";const data={...payload,created_by:adminUser.id};delete data.student_id;data.student_id=payload.student_id;if(rawId){result=await db.from(table).update(data).eq("id",rawId.replace("invite:",""))}else{result=await db.from(table).insert(data)}}else{const update={...payload};delete update.email;result=await db.from("profiles").update(update).eq("id",rawId)}
if(result.error){msg(result.error.message,true);return}$("studentModal").classList.add("hidden");msg(rawId?"Changes saved.":"Invitation saved. Share the portal URL with the student and ask them to register with this email.");await refreshAll()};
window.editStudent=id=>{const s=studentsCache.find(x=>x.id===id);if(s)openStudentForm(s)};
window.cancelInvite=async id=>{if(!confirm("Cancel this unused invitation?"))return;const {error}=await db.from("student_invites").delete().eq("id",id);if(error){msg(error.message,true);return}msg("Invitation cancelled.");await refreshAll()};
window.toggleStatus=(studentId,status)=>{const s=studentsCache.find(x=>x.student_id===studentId);const card=[...document.querySelectorAll(".student-record-card")].find(c=>c.textContent.includes(studentId));const btn=card?.querySelector(".student-card-actions button");if(btn)studentConfirm(btn,"toggleStatus",studentId,status)};

window.studentConfirm=(button,action,id,status)=>{
 const card=button.closest(".student-record-card"),slot=card?.querySelector(".student-confirm");if(!slot)return;
 document.querySelectorAll(".student-confirm").forEach(el=>{if(el!==slot)el.innerHTML=""});
 const labels={toggleStatus:status==="active"?"Deactivate this student's digital ID?":"Activate this student's digital ID?",deleteStudent:"Permanently delete this student and ALL associated data?",cancelInvite:"Cancel this unused invitation?"};
 const danger=action!=="toggleStatus"||status==="active";
 slot.innerHTML=`<div class="inline-confirm ${danger?"confirm-danger":"confirm-good"}"><div><b>${labels[action]||"Confirm this action?"}</b><small>${action==="deleteStudent"?"This permanently removes the student's login account, profile, QR identity, attendance, documents, requests, support tickets, invitations, email events and stored student files. This cannot be undone.":action==="toggleStatus"?"The student's public QR verification status will change.":"The invitation will no longer be claimable."}</small></div><div class="inline-confirm-actions"><button class="btn ${danger?"danger":"good"}" onclick="runStudentAction('${action}','${String(id).replace(/'/g,"")}','${String(status||"").replace(/'/g,"")}')">Confirm</button><button class="btn secondary" onclick="this.closest('.student-confirm').innerHTML=''">Go back</button></div></div>`;
};
window.runStudentAction=async(action,id,status)=>{
 const slot=[...document.querySelectorAll(".student-confirm")].find(el=>el.innerHTML.includes(`runStudentAction('${action}','${id}'`));
 if(slot)slot.querySelectorAll("button").forEach(b=>b.disabled=true);
 let error=null;
 if(action==="toggleStatus"){
  const next=status==="active"?"inactive":"active";
  const result=await db.rpc("admin_set_student_status",{p_student_id:id,p_status:next});error=result.error;
  if(!error)msg(`Student ID ${next==="active"?"activated":"deactivated"}.`);
 }else if(action==="deleteStudent"){
  const result=await db.functions.invoke("studentid-delete-student",{body:{student_id:id}});
  error=result.error;
  if(!error&&result.data?.error)error=new Error(result.data.error);
  if(!error)msg("Student account and all associated StudentID records have been permanently deleted.");
 }else if(action==="cancelInvite"){
  const result=await db.from("student_invites").delete().eq("id",id);error=result.error;
  if(!error)msg("Invitation cancelled.");
 }
 if(error){if(slot)slot.querySelectorAll("button").forEach(b=>b.disabled=false);msg(error.message,true);return}
 await refreshAll();
};

let currentQrStudent=null;
window.showQr=id=>{const s=studentsCache.find(x=>x.id===id);if(!s?.qr_token)return;currentQrStudent=s;$("qrTarget").innerHTML="";const url=new URL("verify.html",location.href);url.searchParams.set("token",s.qr_token);currentQr=new QRCode($("qrTarget"),{text:url.href,width:176,height:176,colorDark:"#101d3a",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.H});$("qrName").textContent=s.full_name||s.email;$("qrReg").textContent=s.student_id||"Register number unavailable";$("qrCollege").textContent=s.college_name||"College not provided";$("qrCourse").textContent=s.course||"Course not provided";$("qrDepartment").textContent=s.department||"Department not provided";$("qrYear").textContent="Year: "+(s.year_of_study||"—");$("qrDob").textContent="DOB: "+(s.date_of_birth||"—");$("qrPhone").textContent="Contact: "+(s.phone||"—");$("qrPhoto").src=s.photo_url?publicPhoto(s.photo_url):"";$("qrPhoto").style.display=s.photo_url?"":"none";$("qrCardStatus").textContent=s.status==="active"?"● ID ACTIVE":"● ID DEACTIVATED";$("qrCardStatus").className=s.status==="active"?"qr-status-active":"qr-status-inactive";$("qrTokenShort").textContent="TOKEN · "+String(s.qr_token).slice(0,8).toUpperCase();$("qrModal").classList.remove("hidden")};
$("closeQr").onclick=()=>$("qrModal").classList.add("hidden");$("closeQrBottom").onclick=()=>$("qrModal").classList.add("hidden");
$("downloadQr").onclick=async()=>{const s=currentQrStudent,qr=$("qrTarget").querySelector("canvas");if(!s||!qr){msg("QR code is not ready yet.",true);return}const c=document.createElement("canvas");c.width=1200;c.height=690;const x=c.getContext("2d");const round=(x1,y1,w,hh,r)=>{x.beginPath();x.roundRect(x1,y1,w,hh,r);x.fill()};x.fillStyle="#eaf5ff";x.fillRect(0,0,c.width,c.height);const g=x.createLinearGradient(0,0,1200,690);g.addColorStop(0,"#f7fbff");g.addColorStop(1,"#d8edff");x.fillStyle=g;round(22,22,1156,646,34);x.fillStyle="#0d2a4d";x.fillRect(22,22,1156,12);x.fillStyle="#12365b";x.font="bold 42px Arial";x.fillText("STUDENTID",72,105);x.fillStyle=s.status==="active"?"#087b55":"#b42342";x.font="bold 23px Arial";x.textAlign="right";x.fillText(s.status==="active"?"● ID ACTIVE":"● ID DEACTIVATED",1125,100);x.textAlign="left";x.strokeStyle="#b8d0e5";x.lineWidth=2;x.beginPath();x.moveTo(72,130);x.lineTo(1125,130);x.stroke();x.fillStyle="#0d2543";x.font="bold 38px Arial";x.fillText(String(s.full_name||s.email||"Student").slice(0,34),72,205);x.fillStyle="#16729b";x.font="bold 25px Arial";x.fillText("REGISTER NO.  "+String(s.student_id||"—"),72,252);x.fillStyle="#29435f";x.font="22px Arial";const lines=[`College: ${s.college_name||"Not provided"}`,`Course: ${s.course||"—"}  |  Department: ${s.department||"—"}`,`Year: ${s.year_of_study||"—"}  |  DOB: ${s.date_of_birth||"—"}`,`Contact: ${s.phone||"Not provided"}`];lines.forEach((v,i)=>x.fillText(v.slice(0,66),72,315+i*45));x.fillStyle="#fff";round(820,165,245,245,20);x.drawImage(qr,847,192,191,191);x.fillStyle="#5c7189";x.font="bold 16px Arial";x.fillText("SCAN TO VERIFY DIGITAL ID",790,445);x.fillStyle="#36516d";x.font="bold 17px Arial";x.fillText("VERIFIED DIGITAL IDENTITY",72,590);x.textAlign="right";x.fillText("TOKEN · "+String(s.qr_token).slice(0,8).toUpperCase(),1125,590);x.textAlign="left";x.fillStyle="#167ba5";x.font="bold 17px Arial";x.fillText("POWERED BY STUDENTID",72,635);try{const logo=new Image();logo.src="studentid-logo-light.webp";await new Promise((res,rej)=>{logo.onload=res;logo.onerror=rej});x.drawImage(logo,280,607,130,35)}catch(e){}const a=document.createElement("a");a.download=`StudentID-${(s.student_id||"QR").replace(/[^a-z0-9_-]/gi,"_")}.png`;a.href=c.toDataURL("image/png");a.click();msg("Student QR identity card downloaded.")};


let attendanceStudentsCache=[];
let attendanceRecordsCache=[];
const attendanceStatusLabels={present:'Present',absent:'Absent',late:'Late',leave:'Leave / On duty'};
function attendanceToday(){return new Date().toLocaleDateString('en-CA')}
function uniqueValues(list,key){return [...new Set(list.map(x=>(x[key]||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b))}
function fillAttendanceFilter(id,values,label){const el=$(id);if(!el)return;const old=el.value;el.innerHTML=`<option value="">${label}</option>`+values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');if(values.includes(old))el.value=old}
function filteredBulkStudents(){return attendanceStudentsCache.filter(st=>
  (!$('attBulkDepartment').value||st.department===$('attBulkDepartment').value)&&
  (!$('attBulkCourse').value||st.course===$('attBulkCourse').value)&&
  (!$('attBulkYear').value||st.year_of_study===$('attBulkYear').value)
)}
function renderBulkAttendance(){
 const list=filteredBulkStudents();$('attBulkCount').textContent=`${list.length} students`;
 $('attBulkStudents').innerHTML=list.length?list.map(st=>`<div class="attendance-bulk-row"><label class="attendance-bulk-name"><input class="att-bulk-check" type="checkbox" data-student="${st.id}" checked><span><b>${esc(st.full_name||'Student')}</b><small>${esc(st.student_id||'No register number')} · ${esc(st.department||st.course||'')}</small></span></label><select class="att-bulk-status" data-student="${st.id}" aria-label="Attendance status for ${esc(st.full_name||'student')}"><option value="present">Present</option><option value="absent">Absent</option><option value="late">Late</option><option value="leave">Leave / On duty</option></select></div>`).join(''):'<p class="muted">No students match this class selection.</p>';
}
function filteredAttendanceRecords(){
 const q=($('attFilterSearch')?.value||'').trim().toLowerCase(),from=$('attFilterFrom')?.value||'',to=$('attFilterTo')?.value||'',status=$('attFilterStatus')?.value||'',subject=($('attFilterSubject')?.value||'').trim().toLowerCase();
 return attendanceRecordsCache.filter(r=>{
  const p=r.profiles||{},name=(p.full_name||'').toLowerCase(),sid=(p.student_id||'').toLowerCase(),sub=(r.subject||'').toLowerCase();
  return (!q||name.includes(q)||sid.includes(q))&&(!from||r.attendance_date>=from)&&(!to||r.attendance_date<=to)&&(!status||r.status===status)&&(!subject||sub.includes(subject));
 });
}
function renderAttendanceHistory(){
 const rows=filteredAttendanceRecords();
 $('attendanceRecent').innerHTML=rows.length?rows.map(r=>`<div class="attendance-history-row"><div><b>${esc(r.profiles?.full_name||'Student')} · ${esc(r.profiles?.student_id||'')}</b><small>${esc(r.attendance_date)} · ${esc(r.subject||'General')}</small></div><span class="badge ${r.status==='present'?'':r.status==='absent'?'off':'pending'}">${esc(attendanceStatusLabels[r.status]||r.status)}</span></div>`).join(''):'<p class="muted">No attendance records match these filters.</p>';
}
function renderAttendanceSummary(){
 const today=$('attBulkDate')?.value||attendanceToday(),records=attendanceRecordsCache.filter(r=>r.attendance_date===today);
 const present=records.filter(r=>r.status==='present').length,absent=records.filter(r=>r.status==='absent').length,marked=records.length,rate=marked?Math.round(present/marked*100):0;
 $('attTotalStudents').textContent=attendanceStudentsCache.length;
 $('attPresentToday').textContent=present;
 $('attAbsentToday').textContent=absent;
 $('attRateToday').textContent=marked?`${rate}%`:'—';
}
function renderIndividualAttendance(){
 const id=$('attReportStudent')?.value,box=$('attStudentReport');if(!id){box.innerHTML='Select a student to view their attendance summary.';return}
 const st=attendanceStudentsCache.find(x=>x.id===id),rows=attendanceRecordsCache.filter(r=>r.student_id===id),present=rows.filter(r=>r.status==='present').length,absent=rows.filter(r=>r.status==='absent').length,late=rows.filter(r=>r.status==='late').length,leave=rows.filter(r=>r.status==='leave').length,eligible=present+absent+late,rate=eligible?Math.round((present+late)/eligible*100):0;
 box.innerHTML=`<div class="attendance-report-grid"><div><small>Student</small><b>${esc(st?.full_name||'Student')}</b><span>${esc(st?.student_id||'')}</span></div><div><small>Attendance rate</small><strong>${eligible?rate+'%':'—'}</strong></div><div><small>Present</small><b>${present}</b></div><div><small>Absent</small><b>${absent}</b></div><div><small>Late</small><b>${late}</b></div><div><small>Leave / On duty</small><b>${leave}</b></div></div><p class="hint">${rows.length} recorded entries. Rate is calculated from present + absent + late records; leave is excluded.</p>`;
}
function exportAttendanceCsv(rows,filename){
 const cols=['Student name','Register number','Date','Subject','Status'];const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const csv=[cols.map(quote).join(','),...rows.map(r=>[r.profiles?.full_name,r.profiles?.student_id,r.attendance_date,r.subject||'General',attendanceStatusLabels[r.status]||r.status].map(quote).join(','))].join('\r\n');
 const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);
}
async function refreshAttendanceData(){
 const {data,error}=await db.from('attendance_records').select('*,profiles(full_name,student_id,college_name,department,course,year_of_study)').order('attendance_date',{ascending:false}).limit(2000);
 if(error){$('attendanceRecent').textContent=error.message;return}
 attendanceRecordsCache=data||[];renderAttendanceSummary();renderAttendanceHistory();renderIndividualAttendance();
}
function bindAttendanceControls(){
 if(window.attendanceControlsBound)return;window.attendanceControlsBound=true;
 ['attBulkDepartment','attBulkCourse','attBulkYear'].forEach(id=>$(id).addEventListener('change',renderBulkAttendance));
 $('attMarkAllPresent').onclick=()=>document.querySelectorAll('.att-bulk-status').forEach(x=>x.value='present');
 $('attMarkAllAbsent').onclick=()=>document.querySelectorAll('.att-bulk-status').forEach(x=>x.value='absent');
 $('attBulkDate').addEventListener('change',renderAttendanceSummary);
 ['attFilterSearch','attFilterFrom','attFilterTo','attFilterStatus','attFilterSubject'].forEach(id=>$(id).addEventListener('input',renderAttendanceHistory));
 $('attClearFilters').onclick=()=>{['attFilterSearch','attFilterFrom','attFilterTo','attFilterStatus','attFilterSubject'].forEach(id=>$(id).value='');renderAttendanceHistory()};
 $('attExportCsv').onclick=()=>exportAttendanceCsv(filteredAttendanceRecords(),'studentid-attendance-filtered.csv');
 $('attReportStudent').addEventListener('change',renderIndividualAttendance);
 $('attExportStudent').onclick=()=>{const id=$('attReportStudent').value;if(!id){msg('Select a student first.',true);return}const rows=attendanceRecordsCache.filter(r=>r.student_id===id);exportAttendanceCsv(rows,'studentid-student-attendance.csv')};
 $('attSaveBulk').onclick=async()=>{
  const date=$('attBulkDate').value,subject=$('attBulkSubject').value.trim(),checks=[...document.querySelectorAll('.att-bulk-check:checked')];
  if(!date){msg('Choose an attendance date.',true);return}if(!checks.length){msg('Select at least one student.',true);return}
  const rows=checks.map(c=>({student_id:c.dataset.student,attendance_date:date,status:document.querySelector(`.att-bulk-status[data-student="${c.dataset.student}"]`).value,subject}));
  const btn=$('attSaveBulk');btn.disabled=true;btn.textContent='Saving…';
  const {error}=await db.from('attendance_records').upsert(rows,{onConflict:'student_id,attendance_date,subject'});
  btn.disabled=false;btn.textContent='Save bulk attendance';
  if(error){msg(error.message,true);return}msg(`${rows.length} attendance records saved.`);await refreshAttendanceData();loadCampusTools();
 };
}

async function loadCampusTools(){
 const {data:students,error}=await db.from('profiles').select('id,full_name,student_id,department,college_name,course,year_of_study,email').eq('role','student').order('full_name');
 if(error){msg(error.message,true);return}
 const options=(students||[]).map(s=>`<option value="${s.id}">${esc(s.full_name||'Student')} · ${esc(s.student_id||'')}</option>`).join('');
 attendanceStudentsCache=students||[];
 $('attendanceStudent').innerHTML=options;$('documentStudent').innerHTML=options;
 $('attReportStudent').innerHTML='<option value="">Select a student</option>'+options;
 fillAttendanceFilter('attBulkDepartment',uniqueValues(attendanceStudentsCache,'department'),'All departments');
 fillAttendanceFilter('attBulkCourse',uniqueValues(attendanceStudentsCache,'course'),'All courses');
 fillAttendanceFilter('attBulkYear',uniqueValues(attendanceStudentsCache,'year_of_study'),'All years');
 if(!$('attendanceDate').value)$('attendanceDate').value=attendanceToday();
 if(!$('attBulkDate').value)$('attBulkDate').value=attendanceToday();
 renderBulkAttendance();bindAttendanceControls();await refreshAttendanceData();
 const {data:docs,error:de}=await db.from('student_documents').select('*,profiles(full_name,student_id)').order('created_at',{ascending:false}).limit(12);
 $('documentsRecent').innerHTML=de?esc(de.message):(docs?.length?docs.map(d=>`<div class="request"><b>${esc(d.title)}</b><p class="small muted">${esc(d.profiles?.full_name||'Student')} · ${esc(d.profiles?.student_id||'')} · ${esc(d.document_type)} · ${esc(d.issued_at||'No issue date')} · ${esc(d.delivery_mode||'external_url')}</p>${d.storage_path?`<button class="btn secondary" type="button" onclick="openAdminStudentDocument('${d.id}')">Open private PDF ↗</button>`:`<a href="${esc(d.file_url)}" target="_blank" rel="noopener noreferrer">Open external document ↗</a>`}</div>`).join(''):'No documents issued yet.');
 const {data:news,error:ne}=await db.from('announcements').select('*').order('created_at',{ascending:false}).limit(30);
 $('adminAnnouncements').innerHTML=ne?esc(ne.message):(news?.length?news.map(n=>`<div class="request"><div class="section-heading"><b>${esc(n.title)}</b><span class="badge ${n.published?'':'pending'}">${n.published?'Published':'Draft'}</span></div><p class="small">${esc(n.body)}</p><p class="small muted">${n.audience==='department'?'Department: '+esc(n.department||'—'):'Audience: All students'} · ${new Date(n.created_at).toLocaleString()}</p><div class="actions"><button class="btn secondary" onclick="editAnnouncement('${n.id}')">Edit</button><button class="btn secondary" onclick="toggleAnnouncement('${n.id}',${!n.published})">${n.published?'Unpublish':'Publish'}</button><button class="btn danger" onclick="deleteAnnouncement('${n.id}')">Delete</button></div></div>`).join(''):'No announcements yet.');
 const activationSubjects=['Request ID activation / reactivation','Request review of ID deactivation','Report incorrect ID status','Other Digital ID issue'];
 const {data:tickets,error:te}=await db.from('support_tickets').select('*,profiles(id,full_name,student_id,college_name,status,email)').order('created_at',{ascending:false}).limit(100);
 if(te){$('supportInbox').innerHTML=esc(te.message);$('activationRequestList').innerHTML=esc(te.message);return}
 const all=tickets||[],idTickets=all.filter(t=>activationSubjects.includes(t.subject)),general=all.filter(t=>!activationSubjects.includes(t.subject));
 const openIds=idTickets.filter(t=>['open','in_progress'].includes(t.status));const openSupport=general.filter(t=>['open','in_progress'].includes(t.status));
 $('activationCount').textContent=openIds.length;$('supportCount').textContent=openSupport.length;$('navActivationCount').textContent=openIds.length;$('navSupportCount').textContent=openSupport.length;$('supportQueuePill').textContent=`${openSupport.length} open`;$('activationQueuePill').textContent=`${openIds.length} pending`;
 $('activationRequestList').innerHTML=idTickets.length?idTickets.map(t=>`<article class="request"><div class="section-heading"><div><b>${esc(t.subject)}</b><p class="small muted">${esc(t.profiles?.full_name||'Student')} · ${esc(t.profiles?.student_id||'')} · ${esc(t.profiles?.college_name||'College not provided')}</p></div><span class="badge ${t.status==='resolved'?'':'pending'}">${esc(t.status)}</span></div><p class="small">${esc(t.message)}</p><p class="small muted">Current ID status: <b>${esc(t.profiles?.status||'unknown')}</b> · ${new Date(t.created_at).toLocaleString()}</p>${['open','in_progress'].includes(t.status)?`<div class="actions"><button class="btn good" onclick="resolveIdRequest('${t.id}',true)">Approve & activate ID</button><button class="btn danger" onclick="resolveIdRequest('${t.id}',false)">Reject request</button></div>`:`<p class="small muted">Reviewed response: ${esc(t.admin_reply||'No response recorded')}</p>`}</article>`).join(''):'No ID activation or status requests yet.';
 $('supportInbox').innerHTML=general.length?general.map(t=>`<article class="request"><div class="section-heading"><div><b>${esc(t.subject)}</b><p class="small muted">${esc(t.profiles?.full_name||'Student')} · ${esc(t.profiles?.student_id||'')} · ${esc(t.profiles?.college_name||'College not provided')}</p></div><span class="badge ${t.status==='resolved'||t.status==='closed'?'':'pending'}">${esc(t.status)}</span></div><p class="small">${esc(t.message)}</p><input id="reply-${t.id}" placeholder="Write an administrator response" value="${esc(t.admin_reply||'')}"><div class="actions"><select id="status-${t.id}"><option value="open" ${t.status==='open'?'selected':''}>Open</option><option value="in_progress" ${t.status==='in_progress'?'selected':''}>In progress</option><option value="resolved" ${t.status==='resolved'?'selected':''}>Resolved</option><option value="closed" ${t.status==='closed'?'selected':''}>Closed</option></select><button class="btn secondary" onclick="saveTicket('${t.id}')">Save response</button></div><p class="small muted">${new Date(t.created_at).toLocaleString()}</p></article>`).join(''):'No general support tickets yet.';
}
window.editAnnouncement=async id=>{const {data,error}=await db.from('announcements').select('*').eq('id',id).single();if(error){msg(error.message,true);return}const title=prompt('Announcement title',data.title);if(title===null)return;const body=prompt('Announcement message',data.body);if(body===null)return;const {error:saveError}=await db.from('announcements').update({title:title.trim(),body:body.trim()}).eq('id',id);if(saveError){msg(saveError.message,true);return}msg('Announcement updated.');loadCampusTools()};
window.toggleAnnouncement=async(id,published)=>{const {error}=await db.from('announcements').update({published}).eq('id',id);if(error){msg(error.message,true);return}msg(published?'Announcement published.':'Announcement unpublished.');loadCampusTools()};
window.deleteAnnouncement=async id=>{if(!confirm('Delete this announcement permanently?'))return;const {error}=await db.from('announcements').delete().eq('id',id);if(error){msg(error.message,true);return}msg('Announcement deleted.');loadCampusTools()};
window.resolveIdRequest=async(ticketId,approve)=>{const note=prompt(approve?'Optional note for the student:':'Reason for rejecting this activation request:','');if(note===null)return;const ticket=await db.from('support_tickets').select('id,profiles(student_id,full_name)').eq('id',ticketId).single();if(ticket.error){msg(ticket.error.message,true);return}const studentRegister=ticket.data?.profiles?.student_id;if(approve){if(!studentRegister){msg('Student register number could not be resolved. Check the student record before approving.',true);return}const {error}=await db.rpc('admin_set_student_status',{p_student_id:studentRegister,p_status:'active'});if(error){msg(error.message,true);return}}const {error}=await db.from('support_tickets').update({status:approve?'resolved':'closed',admin_reply:note|| (approve?'Your Digital ID has been activated.':'Your activation request was not approved. Please contact the administrator for further guidance.'),updated_at:new Date().toISOString()}).eq('id',ticketId);if(error){msg(error.message,true);return}msg(approve?'ID activated and request resolved.':'Request rejected; ID status was not changed.');await refreshAll();await loadCampusTools()};
window.saveTicket=async id=>{const admin_reply=$(`reply-${id}`).value.trim(),status=$(`status-${id}`).value;const {error}=await db.from('support_tickets').update({admin_reply,status,updated_at:new Date().toISOString()}).eq('id',id);if(error){msg(error.message,true);return}msg('Support ticket updated.');loadCampusTools()};
$('announcementForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const {error}=await db.from('announcements').insert({title:String(f.get('title')).trim(),body:String(f.get('body')).trim(),audience:f.get('audience'),department:String(f.get('department')||'').trim()||null,published:f.get('published')==='on',created_by:adminUser.id});if(error){msg(error.message,true);return}e.target.reset();msg('Announcement saved.');loadCampusTools()};
$('attendanceForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const {error}=await db.from('attendance_records').upsert({student_id:f.get('student_id'),attendance_date:f.get('attendance_date'),status:f.get('status'),subject:String(f.get('subject')||'').trim()},{onConflict:'student_id,attendance_date,subject'});if(error){msg(error.message,true);return}msg('Attendance saved.');e.target.reset();$('attendanceDate').value=attendanceToday();await refreshAttendanceData()};
const documentMode=$('documentMode');
function syncDocumentMode(){const mode=documentMode.value;$('externalDocumentFields').hidden=mode!=='external_url';$('generatedDocumentFields').hidden=mode!=='generated';$('uploadedDocumentFields').hidden=mode!=='uploaded';$('documentUrl').required=mode==='external_url';$('documentFile').required=mode==='uploaded'}
documentMode.addEventListener('change',syncDocumentMode);syncDocumentMode();
$('documentIssueDate').value=new Date().toISOString().slice(0,10);
window.openAdminStudentDocument=async id=>{const {data,error}=await db.from('student_documents').select('storage_path,file_name').eq('id',id).single();if(error||!data?.storage_path){msg(error?.message||'Stored file path not found.',true);return}const {data:link,error:linkError}=await db.storage.from('student-documents').createSignedUrl(data.storage_path,300);if(linkError){msg(linkError.message,true);return}window.open(link.signedUrl,'_blank','noopener')};
function makeStudentDocumentPdf(profile,title,issuedAt,body){if(!window.jspdf?.jsPDF)throw new Error('PDF generator could not load. Check your internet connection and reload the admin portal.');const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'mm',format:'a4'});const w=210;doc.setFillColor(9,31,58);doc.rect(0,0,w,30,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(17);doc.text('STUDENTID',18,19);doc.setFontSize(9);doc.setFont('helvetica','normal');doc.text('OFFICIAL STUDENT DOCUMENT',w-18,19,{align:'right'});doc.setDrawColor(32,132,174);doc.setLineWidth(1);doc.roundedRect(12,38,w-24,244,3,3,'S');doc.setTextColor(16,38,66);doc.setFont('helvetica','bold');doc.setFontSize(20);doc.text(title, w/2,59,{align:'center',maxWidth:165});doc.setDrawColor(26,150,177);doc.line(48,68,162,68);doc.setFont('helvetica','normal');doc.setFontSize(12);doc.setTextColor(42,58,78);const intro=body||`This is to certify that the following student information is recorded in the StudentID system as provided by the institution.`;const lines=doc.splitTextToSize(intro,150);doc.text(lines,w/2,88,{align:'center'});let y=88+lines.length*7+12;const rows=[['Student name',profile.full_name],['Register number',profile.student_id],['College / Institution',profile.college_name],['Course',profile.course],['Department',profile.department],['Year of study',profile.year_of_study],['Issue date',issuedAt]];rows.forEach(([label,value])=>{if(value===null||value===undefined||String(value).trim()==='')return;doc.setFont('helvetica','bold');doc.setTextColor(21,76,111);doc.text(label+':',34,y);doc.setFont('helvetica','normal');doc.setTextColor(35,48,64);doc.text(String(value),82,y,{maxWidth:92});y+=10});doc.setDrawColor(100,130,155);doc.line(125,245,178,245);doc.setFontSize(9);doc.text('Authorised signatory',151,251,{align:'center'});doc.setFontSize(8);doc.setTextColor(100,116,135);doc.text('Generated through StudentID · Verify the issuing institution before official use.',w/2,270,{align:'center',maxWidth:175});return doc.output('blob')}
$('documentForm').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,f=new FormData(form),mode=f.get('delivery_mode'),studentId=String(f.get('student_id')||''),title=String(f.get('title')||'').trim(),issuedAt=String(f.get('issued_at')||'');if(!studentId||!title||!issuedAt){msg('Choose a student and enter the document title and issue date.',true);return}const submit=$('issueDocumentButton');if(submit.disabled)return;submit.disabled=true;submit.textContent='Preparing document…';let uploadedPath=null;try{let fileUrl='',storagePath=null,fileName='';if(mode==='external_url'){fileUrl=String(f.get('file_url')||'').trim();if(!/^https:\/\//i.test(fileUrl))throw new Error('Enter a valid HTTPS document URL.')}else{const student=(studentsCache||[]).find(x=>x.id===studentId);if(!student)throw new Error('Student profile could not be loaded. Refresh the student list and try again.');let blob;if(mode==='uploaded'){const file=f.get('document_file');if(!file||!file.size)throw new Error('Choose a PDF file to upload.');if(file.type!=='application/pdf'&&!file.name.toLowerCase().endsWith('.pdf'))throw new Error('Only PDF files are accepted.');if(file.size>10*1024*1024)throw new Error('PDF must be 10 MB or smaller.');blob=file;fileName=file.name}else if(mode==='generated'){blob=makeStudentDocumentPdf(student,title,issuedAt,String(f.get('document_body')||'').trim());fileName=title.replace(/[^a-z0-9_-]+/gi,'-')+'.pdf'}else throw new Error('Choose a document delivery option.');const safeName=(fileName||'document.pdf').replace(/[^a-z0-9._-]/g,'_');storagePath=`${studentId}/${crypto.randomUUID()}-${safeName}`;const {error:uploadError}=await db.storage.from('student-documents').upload(storagePath,blob,{contentType:'application/pdf',upsert:false});if(uploadError)throw uploadError;uploadedPath=storagePath;fileUrl=`storage://${storagePath}`}const {error:insertError}=await db.from('student_documents').insert({student_id:studentId,title,document_type:f.get('document_type'),file_url:fileUrl,issued_at:issuedAt,delivery_mode:mode,storage_path:storagePath,file_name:fileName||null});if(insertError)throw insertError;msg(mode==='external_url'?'External document link issued to student.':mode==='generated'?'PDF generated and issued to the student.':'PDF uploaded and issued to the student.');form.reset();$('documentIssueDate').value=new Date().toISOString().slice(0,10);syncDocumentMode();await loadCampusTools()}catch(err){if(uploadedPath)await db.storage.from('student-documents').remove([uploadedPath]);msg(err.message||'Could not issue the document.',true)}finally{submit.disabled=false;submit.textContent='Issue document to student'}};
function humanizeChangeLabel(key){
 const labels={full_name:'Full name',student_id:'Register number',email:'Email address',phone:'Contact number',college_name:'College name',department:'Department',course:'Course',year_of_study:'Year of study',date_of_birth:'Date of birth',gender:'Gender',blood_group:'Blood group',address:'Address',photo_url:'Profile photo',status:'Digital ID status',profile_completed:'Profile completion',profile_locked:'Profile lock'};
 return labels[key]||String(key).replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
}
function formatChangeValue(key,value){
 if(value===null||value===undefined||value==='')return'<span class="change-empty">Not provided</span>';
 if(key==='photo_url'){
  const raw=String(value),isUrl=/^https?:\/\//i.test(raw);
  const filename=raw.split('/').pop().split('?')[0].replace(/^[0-9a-f-]{20,}-/i,'');
  return `<span class="change-photo-value">▧ ${isUrl?'Updated profile photo':'New profile photo submitted'}${filename?` <small>${esc(filename)}</small>`:''}</span>${isUrl?`<a class="change-photo-link" href="${esc(raw)}" target="_blank" rel="noopener">View photo ↗</a>`:''}`;
 }
 if(typeof value==='boolean')return value?'Yes':'No';
 if(typeof value==='object')return `<span>${esc(JSON.stringify(value))}</span>`;
 if(key==='date_of_birth'){
  const d=new Date(String(value)+'T00:00:00');
  if(!Number.isNaN(d.getTime()))return esc(d.toLocaleDateString(undefined,{day:'2-digit',month:'long',year:'numeric'}));
 }
 if(key==='gender')return esc(String(value).replace(/^./,c=>c.toUpperCase()));
 return esc(String(value));
}
function renderRequestedChanges(changes){
 if(!changes||typeof changes!=='object'||Array.isArray(changes)||!Object.keys(changes).length)return'<div class="change-empty-state">No field changes were included in this request.</div>';
 return `<div class="request-changes"><div class="request-changes-heading"><span>REQUESTED CHANGES</span><small>${Object.keys(changes).length} field${Object.keys(changes).length===1?'':'s'}</small></div><div class="request-change-grid">${Object.entries(changes).map(([key,value])=>`<div class="request-change-item"><span class="request-change-label">${esc(humanizeChangeLabel(key))}</span><div class="request-change-value">${formatChangeValue(key,value)}</div></div>`).join('')}</div></div>`;
}
async function loadRequests(){const {data,error}=await db.from("update_requests").select("*,profiles(full_name,email,student_id,college_name)").order("created_at",{ascending:false});if(error){$("requestList").textContent=error.message;return}const all=data||[],pending=all.filter(r=>r.status==="pending");$("pendingCount").textContent=pending.length;$("navPendingRequests").textContent=pending.length;$("profileQueuePill").textContent=`${pending.length} pending`;$("requestList").innerHTML=all.length?all.map(r=>`<div class="request"><b>${esc(r.profiles?.full_name||r.profiles?.email||"Student")}</b> <span class="badge ${r.status==="pending"?"pending":r.status==="rejected"?"rejected":r.status==="approved"?"approved":""}">${esc(r.status)}</span><p class="small muted">${esc(r.profiles?.student_id||"")} · ${esc(r.profiles?.college_name||"College not provided")} · ${esc(r.reason||"No reason supplied")} · ${new Date(r.created_at).toLocaleString()}</p>${renderRequestedChanges(r.requested_changes)}${r.status==="pending"?`<div class="actions"><button class="btn good" onclick="reviewRequest('${r.id}',true)">Approve & apply</button><button class="btn danger" onclick="reviewRequest('${r.id}',false)">Reject</button></div>`:""}</div>`).join(""):'No update requests yet.'}
window.reviewRequest=async(id,approve)=>{const note=prompt(approve?"Admin note (optional):":"Reason for rejection (optional):","");const {error}=await db.rpc("review_update_request",{p_request_id:id,p_approve:approve,p_admin_note:note||null});if(error){msg(error.message,true);return}msg(approve?"Request approved; profile changes applied.":"Request rejected.");const req=await db.from("update_requests").select("student_id,profiles(full_name,email,student_id)").eq("id",id).single();await notify("student_update_reviewed",{approved:approve,student_name:req.data?.profiles?.full_name,student_email:req.data?.profiles?.email,student_id:req.data?.profiles?.student_id,admin_note:note||""});await refreshAll()};
function renderAdminDrawer(){const p=adminProfile||{};$("adminSettingsName").textContent=p.full_name||"Administrator";$("adminSettingsEmail").textContent=p.email||adminUser?.email||"—";$("adminSettingsAvatar").innerHTML=p.photo_url?`<img src="${publicPhoto(p.photo_url)}" alt="">`:"🛡️";$("adminPhoto").src=p.photo_url?publicPhoto(p.photo_url):"";$("adminPhoto").style.display=p.photo_url?"":"none";$("adminDetails").innerHTML=[["Name",p.full_name],["Email",p.email||adminUser.email],["Phone",p.phone]].map(([k,v])=>`<div class="field"><small>${k}</small><strong>${esc(v||"Not provided")}</strong></div>`).join("")}$("openAdminProfile").onclick=()=>{renderAdminDrawer();$("adminDrawer").classList.remove("hidden");$("adminDrawerScrim").classList.remove("hidden")};
async function refreshAdminManagement(){
 const notice=$("adminCountNotice"),list=$("adminList"),btn=$("grantAdminAccess");
 if(notice)notice.textContent="Loading administrator count…";
 if(list)list.textContent="Loading administrators…";
 const {data,error}=await db.from("profiles").select("id,full_name,email").eq("role","admin").order("created_at",{ascending:true});
 if(error){if(notice)notice.textContent="Could not load administrator list: "+error.message;if(list)list.textContent="Please report this settings issue to the website developer.";return}
 const admins=data||[];if(notice)notice.textContent=`${admins.length} of 5 administrator profiles are currently in use.`;
 if(list)list.innerHTML=admins.length?admins.map((a,i)=>`<div class="admin-management-list-item"><div class="admin-management-person"><b>${esc(a.full_name||"Administrator")}</b><small>${esc(a.email||"Email unavailable")}</small><span class="badge ${a.id===adminUser?.id?"success":"info"}">${a.id===adminUser?.id?"You":"Admin "+(i+1)}</span></div>${a.id===adminUser?.id?'<span class="admin-self-note">Your access · Protected</span>':`<button class="btn danger admin-revoke-btn" type="button" onclick="revokeAdminAccess('${a.id}')">Remove admin access</button>`}</div>`).join(""):'<div class="notice">No administrator profiles found.</div>';
 if(btn){btn.disabled=admins.length>=5;btn.textContent=admins.length>=5?"Administrator limit reached":"Grant administrator access";}
}
window.revokeAdminAccess=async(userId)=>{
 const confirmed=confirm('Remove administrator access from this account?\n\nTheir StudentID login account will NOT be deleted. Their role will be changed to student and their ID status set to inactive. You cannot remove your own account or the last administrator.');
 if(!confirmed)return;
 const buttons=[...document.querySelectorAll('.admin-revoke-btn')];buttons.forEach(b=>b.disabled=true);
 try{
  const {data,error}=await db.rpc('admin_revoke_admin_access',{p_user_id:userId});
  if(error)throw error;
  msg(`Administrator access removed from ${data?.email||'the selected account'}. (${data?.admin_count??'Updated'}/5 admins remain)`);
  await refreshAdminManagement();await refreshAll();
 }catch(err){msg(err.message||'Could not remove administrator access.',true);await refreshAdminManagement()}
 finally{buttons.forEach(b=>b.disabled=false)}
};
$("openAdminManagement").onclick=async()=>{$("adminManagementModal").classList.remove("hidden");await refreshAdminManagement()};
function closeAdminManagement(){$("adminManagementModal").classList.add("hidden")}
$("closeAdminManagement").onclick=closeAdminManagement;
$("adminManagementModal").addEventListener("click",e=>{if(e.target.id==="adminManagementModal")closeAdminManagement()});
$("grantAdminAccess").onclick=async()=>{
 const email=$("newAdminEmail").value.trim().toLowerCase(),btn=$("grantAdminAccess");
 if(!email||!email.includes("@")){msg("Enter a valid email address.",true);return}
 btn.disabled=true;btn.textContent="Checking and adding…";
 try{const {data,error}=await db.rpc("admin_promote_user_by_email",{p_email:email});if(error)throw error;msg(`Administrator access granted to ${email}. (${data?.admin_count||"Updated"}/5)`);$("newAdminEmail").value="";await refreshAdminManagement();await refreshAll();}
 catch(err){msg(err.message||"Could not add this administrator.",true)}
 finally{btn.disabled=false; if($("adminManagementModal")&&!$("adminManagementModal").classList.contains("hidden"))await refreshAdminManagement();}
};
$("adminChip").onclick=()=>{$("adminDrawer").classList.remove("hidden");$("adminDrawerScrim").classList.remove("hidden")};function closeAdminDrawer(){$("adminDrawer").classList.add("hidden");$("adminDrawerScrim").classList.add("hidden")}$("closeAdminDrawer").onclick=closeAdminDrawer;$("adminDrawerScrim").onclick=closeAdminDrawer;$("editAdminProfile").onclick=async()=>{const name=prompt("Administrator display name",adminProfile?.full_name||"");if(name===null)return;const phone=prompt("Phone number",adminProfile?.phone||"");if(phone===null)return;const {error}=await db.from("profiles").update({full_name:name.trim(),phone:phone.trim()||null}).eq("id",adminUser.id);if(error){msg(error.message,true);return}const q=await db.from("profiles").select("*").eq("id",adminUser.id).single();adminProfile=q.data;$("adminChipName").textContent=adminProfile.full_name||adminUser.email;renderAdminDrawer();msg("Admin details updated.")};$("adminPhotoFile").onchange=async e=>{try{const path=await uploadPhoto(e.target.files[0],adminUser.id);const {error}=await db.from("profiles").update({photo_url:path}).eq("id",adminUser.id);if(error)throw error;adminProfile.photo_url=path;$("adminChipAvatar").innerHTML=`<img src="${publicPhoto(path)}" style="width:34px;height:34px;border-radius:50%;object-fit:cover">`;renderAdminDrawer()}catch(err){msg(err.message,true)}};$("deleteAdminPhoto").onclick=async()=>{const {error}=await db.from("profiles").update({photo_url:null}).eq("id",adminUser.id);if(error){msg(error.message,true);return}adminProfile.photo_url=null;$("adminChipAvatar").textContent="🛡️";renderAdminDrawer()};

function csvSafeValue(value){
 let v=value==null?'':String(value);
 // Prevent spreadsheet formula execution while preserving ordinary values.
 if(/^[\s]*[=+\-@]/.test(v))v="'"+v;
 return '"'+v.replace(/"/g,'""')+'"';
}
function csvDownload(filename,rows){
 const csv=rows.map(row=>row.map(csvSafeValue).join(',')).join('\r\n');
 const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function showCsvExportPreview({filename,rows,description,fields}){
 const old=document.getElementById('csvExportPreview');if(old)old.remove();
 const modal=document.createElement('div');modal.id='csvExportPreview';modal.className='csv-export-backdrop';
 const count=Math.max(0,rows.length-1);
 modal.innerHTML=`<section class="csv-export-dialog" role="dialog" aria-modal="true" aria-labelledby="csvPreviewTitle">
  <button class="csv-export-close" type="button" aria-label="Close">×</button>
  <span class="section-kicker">EXPORT PREVIEW</span><h2 id="csvPreviewTitle">Review CSV export</h2>
  <p class="muted">${esc(description)}</p>
  <div class="csv-export-stats"><div><small>Records</small><strong>${count.toLocaleString()}</strong></div><div><small>Columns</small><strong>${(rows[0]||[]).length}</strong></div><div><small>Format</small><strong>CSV · UTF-8</strong></div></div>
  <div class="csv-export-file"><small>FILE NAME</small><b>${esc(filename)}</b></div>
  <div class="csv-export-fields"><b>Included details</b><div>${fields.map(f=>`<span>${esc(f)}</span>`).join('')}</div></div>
  <p class="csv-export-note">The file contains ${count.toLocaleString()} data row${count===1?'':'s'} plus a header row. Student information is confidential; store and share this export securely.</p>
  <div class="csv-export-actions"><button class="btn secondary csv-cancel" type="button">Go back</button><button class="btn csv-confirm" type="button">↓ Download CSV</button></div>
 </section>`;
 document.body.appendChild(modal);
 const close=()=>modal.remove();
 modal.querySelector('.csv-export-close').onclick=close;
 modal.querySelector('.csv-cancel').onclick=close;
 modal.addEventListener('click',e=>{if(e.target===modal)close()});
 modal.querySelector('.csv-confirm').onclick=()=>{csvDownload(filename,rows);close();msg(`CSV exported successfully · ${count} records.`)};
}
function monthKey(d){const x=new Date(d);return Number.isNaN(x.getTime())?'':`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}`}
function niceMonth(k){if(!k)return'—';const [y,m]=k.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString(undefined,{month:'short'})}
function collegeSummary(){
 const map=new Map();
 (studentsCache||[]).filter(s=>!s.invite_pending).forEach(s=>{const name=(s.college_name||'College not provided').trim();if(!map.has(name))map.set(name,{name,total:0,active:0,inactive:0,complete:0});const c=map.get(name);c.total++;if(s.status==='active')c.active++;else c.inactive++;if(s.profile_completed)c.complete++});
 return [...map.values()].sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name));
}
async function loadAdminAnalytics(){
 if(!db)return;
 const profiles=(studentsCache||[]).filter(s=>!s.invite_pending);
 const months=[];const now=new Date();for(let i=5;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1);months.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`)}
 const counts=Object.fromEntries(months.map(m=>[m,0]));profiles.forEach(s=>{const k=monthKey(s.created_at);if(k in counts)counts[k]++});
 const max=Math.max(1,...Object.values(counts));
 const chart=$('registrationChart');if(chart)chart.innerHTML=months.map(m=>`<div class="bar-month"><div class="bar-track"><div class="bar-fill" style="height:${Math.max(3,counts[m]/max*100)}%"></div></div><b>${counts[m]}</b><small>${niceMonth(m)}</small></div>`).join('');
 const colleges=collegeSummary(),cc=$('collegeChart');
 if(cc)cc.innerHTML=colleges.length?colleges.slice(0,6).map(c=>`<div><div class="college-bar-head"><span>${esc(c.name)}</span><b>${c.total}</b></div><div class="college-track"><span style="width:${Math.max(3,c.total/Math.max(1,profiles.length)*100)}%"></span></div></div>`).join(''):'<p class="muted small">No college details have been added yet.</p>';
 const recent=$('recentRegistrations');if(recent)recent.innerHTML=profiles.slice().sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0)).slice(0,5).map(s=>`<div class="activity-item"><span class="activity-mark">♙</span><div><b>${esc(s.full_name||'Student')}</b><small>${esc(s.student_id||'No register number')} · ${esc(s.college_name||'College not provided')} · ${s.created_at?new Date(s.created_at).toLocaleDateString():'Date unavailable'}</small></div></div>`).join('')||'<p class="muted small">No student accounts yet.</p>';
 const pending=$('pendingWorkList');if(pending){const tasks=[['Profile requests',Number($('pendingCount')?.textContent||0),'#requests','↻'],['ID status requests',Number($('activationCount')?.textContent||0),'#activationRequests','◉'],['Pending invitations',Number($('inviteCount')?.textContent||0),'#invitations','✉'],['Open support tickets',Number($('supportCount')?.textContent||0),'#supportManager','☏']];pending.innerHTML=tasks.map(t=>`<a class="activity-item" href="${t[2]}" style="text-decoration:none"><span class="activity-mark">${t[3]}</span><div style="flex:1"><b>${t[0]}</b><small>Open queue to review pending work</small></div><strong>${t[1]}</strong></a>`).join('')}
 renderCollegeDirectory();
 await loadActivityTimeline();
}
function renderCollegeDirectory(){
 const target=$('collegeDirectory');if(!target)return;const q=($('collegeSearch')?.value||'').trim().toLowerCase();
 const rows=collegeSummary().filter(c=>c.name.toLowerCase().includes(q));
 target.innerHTML=rows.length?rows.map(c=>`<article class="college-entry"><h3>${esc(c.name)}</h3><p>StudentID organization directory</p><div class="college-stats"><span>Total students<b>${c.total}</b></span><span>Active IDs<b>${c.active}</b></span><span>Deactivated IDs<b>${c.inactive}</b></span></div></article>`).join(''):'<p class="muted small">No matching college records. Add college details when inviting or editing a student.</p>';
}
async function loadActivityTimeline(){
 const target=$('activityTimeline');if(!target||!db)return;
 const profiles=(studentsCache||[]).filter(s=>!s.invite_pending).map(s=>({kind:'Student registered',who:s.full_name||s.email||'Student',detail:`${s.student_id||'No register number'} · ${s.college_name||'College not provided'}`,date:s.created_at,icon:'♙'}));
 let reqs=[];try{const r=await db.from('update_requests').select('id,status,reason,created_at,profiles(full_name,student_id)').order('created_at',{ascending:false}).limit(12);if(!r.error)reqs=(r.data||[]).map(x=>({kind:'Profile update request',who:x.profiles?.full_name||'Student',detail:`${x.profiles?.student_id||''} · ${x.status||'pending'} · ${x.reason||'No reason supplied'}`,date:x.created_at,icon:'↻'}))}catch(e){}
 const items=[...profiles,...reqs].filter(x=>x.date).sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,20);
 target.innerHTML=items.length?items.map(x=>`<div class="activity-item"><span class="activity-mark">${x.icon}</span><div><b>${esc(x.kind)} · ${esc(x.who)}</b><small>${esc(x.detail)} · ${new Date(x.date).toLocaleString()}</small></div></div>`).join(''):'<p class="muted small">No recent activity records found.</p>';
}
function exportStudentReport(){
 const fields=['Profile ID','Register number','Full name','Email','Contact number','College name','Department','Course','Year of study','Date of birth','Gender','Blood group','Address','Profile completed','Profile locked','Account status','Registered at','Last updated'];
 const rows=[fields];
 (studentsCache||[]).filter(s=>!s.invite_pending).forEach(s=>rows.push([s.id,s.student_id,s.full_name,s.email,s.phone,s.college_name,s.department,s.course,s.year_of_study,s.date_of_birth,s.gender,s.blood_group,s.address,s.profile_completed?'Yes':'No',s.profile_locked?'Yes':'No',s.status,s.created_at,s.updated_at]));
 showCsvExportPreview({filename:'studentid-student-register.csv',rows,description:'Complete registered-student directory with identity, college, contact, profile and account-status details.',fields});
}
function exportCollegeReport(){
 const fields=['College name','Total registered students','Active digital IDs','Deactivated digital IDs','Completed profiles'];
 const rows=[fields];collegeSummary().forEach(c=>rows.push([c.name,c.total,c.active,c.inactive,c.complete]));
 showCsvExportPreview({filename:'studentid-college-summary.csv',rows,description:'StudentID totals grouped by college, including ID status and profile completion.',fields});
}
function exportInviteReport(){
 const fields=['Invitation record ID','Student name','Official email','Register number','College name','Department','Course','Year of study','Phone','Created at','Claimed at','Invitation status'];
 const rows=[fields];(studentsCache||[]).filter(s=>s.invite_pending).forEach(s=>rows.push([s.id,s.full_name,s.email,s.student_id,s.college_name,s.department,s.course,s.year_of_study,s.phone,s.created_at,s.claimed_at,'Pending']));
 showCsvExportPreview({filename:'studentid-pending-invitations.csv',rows,description:'Invitations that have not yet been claimed, with the student and academic details entered by the administrator.',fields});
}
async function exportRequestReport(){
 const fields=['Request ID','Student name','Register number','Request status','Reason','Submitted at','Reviewed at','Admin note','Requested changes'];
 const {data,error}=await db.from('update_requests').select('*,profiles(full_name,student_id)').order('created_at',{ascending:false});
 if(error){msg(error.message,true);return}
 const rows=[fields];(data||[]).forEach(r=>rows.push([r.id,r.profiles?.full_name,r.profiles?.student_id,r.status,r.reason,r.created_at,r.reviewed_at,r.admin_note,JSON.stringify(r.requested_changes)]));
 showCsvExportPreview({filename:'studentid-profile-requests.csv',rows,description:'Student-submitted profile correction requests, review decisions, administrator notes and requested field changes.',fields});
}
$('collegeSearch')?.addEventListener('input',renderCollegeDirectory);
$('refreshColleges')?.addEventListener('click',async()=>{await refreshAll();msg('College directory refreshed.')});
$('exportColleges')?.addEventListener('click',exportCollegeReport);
$('reportStudents')?.addEventListener('click',exportStudentReport);
$('reportInvites')?.addEventListener('click',exportInviteReport);
$('reportRequests')?.addEventListener('click',exportRequestReport);
$('reportColleges')?.addEventListener('click',exportCollegeReport);
$('refreshActivity')?.addEventListener('click',loadActivityTimeline);

const adminPageMeta={overview:["Admin dashboard","Your StudentID administration control center."],students:["Student records","Search, review and manage registered student identities."],colleges:["College directory","Review the colleges represented across StudentID records."],reports:["Reports & exports","Generate downloadable operational reports from current records."],activityLogs:["Activity timeline","Review recent account registrations and request activity."],invitations:["Student invitations","Create invitations and track student onboarding."],requests:["Profile requests","Review and decide on student profile corrections."],activationRequests:["ID activation requests","Review requests to reactivate or correct digital ID status."],announcements:["Announcements","Publish and manage campus communications."],attendanceManager:["Attendance","Record and review student attendance."],documentsManager:["Documents","Issue and manage certificates and student documents."],supportManager:["Support inbox","Respond to student questions and support tickets."],adminSettings:["Admin settings","Manage your administrator profile and portal configuration."]};
function showAdminPage(id,updateHash=true){
 if(!Object.prototype.hasOwnProperty.call(adminPageMeta,id))id="overview";
 const pages=[...document.querySelectorAll("#app .admin-page")];
 let found=false;
 pages.forEach(el=>{
   const active=el.id===id;
   if(active)found=true;
   el.classList.toggle("is-current",active);
   if(active){
     el.hidden=false;
     el.removeAttribute("hidden");
     el.classList.add("is-current");
     el.style.setProperty("display","block","important");
     el.style.setProperty("visibility","visible","important");
     el.style.setProperty("opacity","1","important");
     el.style.setProperty("height","auto","important");
     el.style.setProperty("min-height","180px","important");
     el.setAttribute("aria-hidden","false");
   }else{
     el.classList.remove("is-current");
     el.hidden=true;
     el.style.setProperty("display","none","important");
     el.setAttribute("aria-hidden","true");
   }
 });
 if(!found){
   const fallback=document.querySelector("#app #overview");
   if(fallback){
     fallback.classList.add("is-current");
     fallback.hidden=false;
     fallback.removeAttribute("hidden");
     fallback.style.setProperty("display","block","important");
     fallback.style.setProperty("visibility","visible","important");
     fallback.style.setProperty("opacity","1","important");
     fallback.setAttribute("aria-hidden","false");
     id="overview";
   }
 }
 document.querySelectorAll(".nav a[href^='#']").forEach(a=>a.classList.toggle("active",a.getAttribute("href")==="#"+id));
 const meta=adminPageMeta[id]||adminPageMeta.overview;
 const heading=document.querySelector("#app .admin-heading");
 const h=heading?.querySelector("h1"),p=heading?.querySelector("p"),eyebrow=heading?.querySelector(".admin-eyebrow");
 if(eyebrow)eyebrow.hidden=id!=="overview";
 const chip=document.getElementById("adminChip");
 if(chip)chip.classList.toggle("hidden",id!=="overview");
 if(h)h.textContent=meta[0];
 if(p)p.textContent=meta[1];
 let back=document.getElementById("adminDashboardBack");
 if(id!=="overview"&&heading&&h){
   if(!back){
     back=document.createElement("button");
     back.id="adminDashboardBack";back.type="button";
     back.className="btn secondary admin-dashboard-back";
     back.innerHTML="← <span>Dashboard</span>";
     back.addEventListener("click",()=>showAdminPage("overview",true));
     heading.insertBefore(back,h);
   }
   back.hidden=false;back.style.setProperty("display","inline-flex","important");
 }else if(back){back.hidden=true;back.style.setProperty("display","none","important");}
 if(updateHash&&location.hash!=="#"+id)history.pushState({adminPage:id},"",location.pathname+location.search+"#"+id);
 window.scrollTo({top:0,behavior:"auto"});
}
document.addEventListener("click",e=>{
 const a=e.target instanceof Element?e.target.closest('a[href^="#"]'):null;
 if(!a)return;
 const id=a.getAttribute("href").slice(1);
 if(Object.prototype.hasOwnProperty.call(adminPageMeta,id)){e.preventDefault();showAdminPage(id,true);}
});
window.addEventListener("hashchange",()=>showAdminPage(location.hash.slice(1)||"overview",false));
window.addEventListener("popstate",()=>showAdminPage(location.hash.slice(1)||"overview",false));
function showAdminWelcome(){const old=$("adminWelcome");if(old)old.remove();const el=document.createElement("div");el.id="adminWelcome";el.className="admin-welcome";el.innerHTML=`<span class="welcome-avatar" aria-hidden="true">✓</span><div><b>Welcome, ${esc(adminProfile?.full_name||adminUser?.email||"Administrator")}!</b><small>Your StudentID administration workspace is ready.</small></div>`;document.body.appendChild(el);setTimeout(()=>el.remove(),3800)}
async function performAdminLogout(){ $("logoutToast").classList.remove("hidden"); $("logout").disabled=true; const top=$("topSignout"); if(top)top.disabled=true; await new Promise(r=>setTimeout(r,1800)); await db.auth.signOut(); location.href="index.html"; } $("logout").onclick=performAdminLogout; $("topSignout").onclick=performAdminLogout; start();
