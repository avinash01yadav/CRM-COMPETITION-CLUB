window.createCardDesk = function({center,client,cropImageFile,escapeHtml:esc,formatDate,batchName,courseExpiry,issue}) {
  const branch = center === "alambagh" ? "Alambagh" : "Kapoorthala";
  const labels = {
    name:"Full name / पूरा नाम", father:"Father's name / पिता का नाम", mother:"Mother's name / माता का नाम",
    dob:"Date of birth / जन्म तिथि", gender:"Gender / लिंग", phone:"Student mobile / विद्यार्थी का मोबाइल",
    parent:"Parent mobile / अभिभावक का मोबाइल", whatsapp:"WhatsApp / व्हाट्सऐप नंबर",
    email:"Email / ईमेल", address:"Address / पूरा पता", blood:"Blood group / रक्त समूह",
    emergency:"Emergency contact / आपातकालीन नंबर", course:"Course / कोर्स"
  };
  const registrationUrl = "https://avinash01yadav.github.io/CRM-COMPETITION-CLUB/register.html?center="+center;
  const image = value => /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(value || "") ? value : "";
  const day = () => new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Kolkata"});
  function register() {
    const crop = document.querySelector("#photoCropDialog");
    document.body.replaceChildren(crop);
    document.body.className = "registration";
    document.title = branch + " | Competition Club Registration";
    const fields = Object.entries(labels).map(([key,label])=>{
      const optional = ["mother","email","blood"].includes(key);
      const options = {gender:["Male / पुरुष","Female / महिला","Other / अन्य"],blood:["A+","A-","B+","B-","AB+","AB-","O+","O-"]};
      const props = 'name="'+key+'" '+(optional?"":"required");
      const type = ["phone","parent","whatsapp","emergency"].includes(key) ?
        'type="tel" inputmode="numeric" pattern="[0-9]{10}" maxlength="10" placeholder="10 digits / 10 अंक"' :
        key==="dob" ? 'type="date" min="1900-01-01" max="'+day()+'"' : key==="email" ? 'type="email" maxlength="120"' : 'maxlength="80"';
      const control = options[key] ? '<select '+props+'><option value="">Select / चुनें</option>'+options[key].map(v=>'<option>'+v+'</option>').join("")+'</select>' :
        key==="address" ? '<textarea '+props+' rows="2" maxlength="400"></textarea>' : '<input '+props+' '+type+'>';
      return '<label>'+label+(optional?"":" *")+control+'</label>';
    });
    const main = document.createElement("main");
    document.body.append(main);
    main.innerHTML = `<img class="regBrand" src="assets/logo-cc-straight.jpg" alt="Competition Club">
      <p class="regBranch">${branch} Center, Lucknow</p><h1>Student ID Registration<br>विद्यार्थी पहचान पत्र पंजीकरण</h1>
      <form><fieldset><legend>Student / विद्यार्थी</legend>${fields.slice(0,5).join("")}${fields[12]}</fieldset>
      <fieldset><legend>Contact / संपर्क</legend>${fields.slice(5,12).join("")}</fieldset>
      <fieldset><legend>Photo &amp; signature / फोटो और हस्ताक्षर</legend>
      <label>Passport photo / पासपोर्ट फोटो *<input id="regPhoto" type="file" accept="image/*" required><img hidden alt="Photo preview"></label>
      <label>Signature (optional) / हस्ताक्षर (वैकल्पिक)<input id="regSign" type="file" accept="image/*"><img hidden alt="Signature preview"></label></fieldset>
      <label class="regConsent"><input type="checkbox" required> I confirm these details for my ID card. / मैं पहचान पत्र के लिए इन विवरणों की पुष्टि करता हूँ।</label>
      <p role="status"></p><button type="submit" class="primary-button">Submit / जमा करें</button></form>`;
    const form = main.querySelector("form"), status = form.querySelector("[role=status]");
    const files = {};
    for (const [selector,key] of [["#regPhoto","photo"],["#regSign","signature"]]) {
      const input = form.querySelector(selector);
      const preview = input.nextElementSibling;
      input.onchange = async ()=>{
        const file = input.files[0];
        files[key] = "";
        preview.hidden = true;
        if (!file) return;
        input.disabled = true;
        try {
          if (key==="photo") files.photo = await cropImageFile(file);
          else {
            const bitmap = await createImageBitmap(file);
            const canvas = document.createElement("canvas");
            const scale = Math.min(1,500/bitmap.width,180/bitmap.height);
            canvas.width = Math.max(1,bitmap.width*scale);
            canvas.height = Math.max(1,bitmap.height*scale);
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "white";
            ctx.fillRect(0,0,canvas.width,canvas.height);
            ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
            bitmap.close();
            files.signature = canvas.toDataURL("image/jpeg",0.85);
          }
          preview.src = files[key];
          preview.hidden = false;
          status.textContent = "";
        } catch {
          input.value = "";
          status.textContent = "Please select the image again. / फोटो दोबारा चुनें।";
        } finally { input.disabled = false; }
      };
    }
    form.onsubmit = async event=>{
      event.preventDefault();
      if (!files.photo || form.querySelector("input:disabled")) return;
      const data = Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
      const button = form.querySelector("button");
      button.disabled = true;
      status.textContent = "Submitting / जमा हो रहा है...";
      try {
        const {error} = await client.rpc("cc_submit_id",{p_center:center,p_form:{...data,...files}});
        if (error) throw error;
        form.innerHTML = "<h2>Submitted for verification</h2><p>फॉर्म जमा हो गया है। पहचान पत्र के लिए रिसेप्शन पर संपर्क करें।</p>";
      } catch {
        button.disabled = false;
        status.textContent = "Not submitted. Check your details and connection. / फॉर्म जमा नहीं हुआ। जानकारी और इंटरनेट जाँचें।";
      }
    };
  }

  function qr(text) {
    const code = window.qrcode(0,"M");
    code.addData(text);
    code.make();
    return code.createDataURL(8,32);
  }
  const mm = 12;
  let brandImages;
  function loadBrand() {
    if (!brandImages) brandImages = Promise.all(["cc-logo.png","cc-tagline.png"].map(async src=>{
      const img = new Image();
      img.src = src;
      await img.decode();
      return img;
    })).catch(error=>{brandImages=null;throw error;});
    return brandImages;
  }
  async function drawCard(l,form,validity,back) {
    const canvas = document.createElement("canvas");
    canvas.width = 54*mm;
    canvas.height = Math.round(85.6*mm);
    const ctx = canvas.getContext("2d");
    const ink = "#152541", blue = "#252963", red = "#ce2142", muted = "#50617a";
    function block(x,y,w,h,color) {ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
    function text(value,x,y,width,size,bold=false,color=ink,align="left") {
      value = String(value || "-");
      ctx.textAlign = align;
      ctx.fillStyle = color;
      const font = () => (bold?"bold ":"")+size+"px Arial, sans-serif";
      ctx.font = font();
      while (size > 25 && ctx.measureText(value).width > width) {
        size--;
        ctx.font = font();
      }
      ctx.fillText(value,x,y,width);
    }
    function mid(value,y,size,bold,color) {text(value,324,y,598,size,bold,color,"center");}
    async function picture(src,x,y,w,h) {
      const img = new Image();
      img.src = src;
      await img.decode();
      const ratio = Math.min(w/img.width,h/img.height);
      const dx = img.width*ratio, dy = img.height*ratio;
      ctx.drawImage(img,x+(w-dx)/2,y+(h-dy)/2,dx,dy);
    }
    function ribbon(y,w,h,slant,color) {
      ctx.fillStyle=color;
      ctx.beginPath();
      ctx.moveTo(648-w,y);
      ctx.lineTo(648,y);
      ctx.lineTo(648,y+h);
      ctx.lineTo(648-w-slant,y+h);
      ctx.fill();
    }
    block(0,0,648,1028,"#c7e7fe");
    // Same 15 x 3 mm punch guide on both faces, centred 5.5 mm from the top.
    ctx.strokeStyle="#7c9eb9";
    ctx.lineWidth=2;
    ctx.setLineDash([7,6]);
    ctx.beginPath();
    ctx.roundRect(234,48,180,36,18);
    ctx.stroke();
    ctx.setLineDash([]);
    const [wordmark,tagline] = await loadBrand();
    ctx.imageSmoothingQuality = "high";
    // Align both supplied artworks to the same edges below the ribbon slot.
    ctx.globalCompositeOperation = "multiply";
    ctx.drawImage(wordmark,36,103,576,62);
    ctx.drawImage(tagline,36,171,576,28);
    ctx.globalCompositeOperation = "source-over";
    mid(branch.toUpperCase()+" CENTER, LUCKNOW",231,23,true,muted);
    const band = back ? 60 : 230;
    block(0,244,648,band,blue);
    ribbon(244,65,band,back?36:125,"#393e85");
    ribbon(244,17,band,back?36:125,red);
    const name = form.name || l.studentName;
    if (back) {
      mid("ATTENDANCE QR",285,30,true,"white");
      ctx.imageSmoothingEnabled = false;
      ctx.globalCompositeOperation = "multiply";
      await picture(qr("CC:"+center+":"+l.id),(canvas.width-410)/2,306,410,410);
      ctx.globalCompositeOperation = "source-over";
      mid(name,742,34,true);
      mid("Roll No. "+l.studentId,779,29,true,blue);
      block(40,802,568,2,"#9abedb");
      block(40,904,568,2,"#9abedb");
      text("EMERGENCY",40,840,280,23,true,muted);
      text("ISSUED ON",350,840,255,23,true,muted);
      text(form.emergency || l.emergencyPhone || l.parentPhone,40,880,280,31,true);
      text(formatDate(day()),350,880,255,30,true);
      mid("Carry this card daily. Do not share it.",946,25,false,muted);
      mid("If found, return to Competition Club reception.",980,25,false,muted);
    } else {
      const photo = image(form.photo || l.studentPhoto);
      block(40,254,172,210,"white");
      if (photo) await picture(photo,45,259,162,200);
      else text("PHOTO",75,368,120,26,true);
      text("STUDENT ROLL NO.",239,293,280,24,true,"#cad9ff");
      text(l.studentId,237,348,285,52,true,"white");
      text("VALID TILL",239,397,225,23,true,"#cad9ff");
      text(validity ? formatDate(validity) : l.validityType==="tillExam"?"Till Exam":"Not recorded",238,441,243,34,true,"white");
      text(name,39,531,570,46,true,blue);
      block(40,552,569,2,"#9abedb");
      text("COURSE",40,586,560,22,true,muted);
      text(l.course,40,621,568,32,true);
      text("BATCH",40,659,560,22,true,muted);
      text(batchName(l),40,694,568,32,true);
      block(40,715,568,2,"#9abedb");
      text("Father",40,762,144,27,false,muted);
      text(form.father || l.parentName,163,762,445,30,true);
      text("Mobile",40,819,133,27,false,muted);
      text(l.phone,163,819,198,30,true);
      text("Blood group",381,819,146,25,false,muted);
      text(form.blood || l.bloodGroup,611,819,69,29,true,red,"right");
      if (image(form.signature)) await picture(form.signature,48,861,204,70);
      block(40,940,230,2,muted);block(378,940,230,2,muted);
      text("Student signature",155,977,230,24,false,muted,"center");
      text("Authorised sign",493,977,230,24,false,muted,"center");
    }
    block(0,1010,648,18,blue);block(0,1010,215,18,"#d72642");
    ctx.strokeStyle="#b5bed0";ctx.strokeRect(0,0,647,1026);
    return canvas;
  }
  async function preview(target,l,form={},validity=courseExpiry(l)) {
    const holder = document.createElement("div");
    holder.className = "cardFaces";
    target.replaceChildren(holder);
    try { holder.append(...await Promise.all([false,true].map(back=>drawCard(l,form,validity,back)))); }
    catch { holder.textContent="Could not load card assets. Check logo and photo."; }
  }
  async function download(cards) {
    if (!cards.length) return false;
    if (cards.some(c=>!c.l.studentId || !image(c.form.photo || c.l.studentPhoto))) {
      alert("Photo and roll number required for every card.");
      return false;
    }
    try {
      const pdf = new window.jspdf.jsPDF({format:"a4",unit:"mm",compress:true});
      // Long-edge duplex: mirror the columns, not the QR image.
      for (let offset=0;offset<cards.length;offset+=9) {
        for (const back of [false,true]) {
          if (offset || back) pdf.addPage();
          for (const [i,card] of cards.slice(offset,offset+9).entries()) {
            const canvas = await drawCard(card.l,card.form,card.validity ?? courseExpiry(card.l),back);
            const column = cards.length === 1 ? 1 : back ? 2-i%3 : i%3;
            const row = cards.length === 1 ? 1 : Math.floor(i/3);
            pdf.addImage(canvas.toDataURL("image/jpeg",0.97),"JPEG",24+column*54,20.1+row*85.6,54,85.6);
          }
        }
      }
      pdf.save(center+"-id-cards-"+day()+".pdf");
      return true;
    } catch { alert("Could not generate PDF. Check photo, logo and PDF library."); return false; }
  }

  let code="", forms=[], view="pending", session=0;
  function lock() { code=""; forms=[]; session++; view="pending"; }
  async function review(action,id=null,student=null) {
    const token = session;
    const {data,error} = await client.rpc("cc_review_id",{p_center:center,p_code:code,p_action:action,p_id:id,p_student:student});
    if (error || token!==session) throw Error("Verification unavailable");
    return data;
  }
  function render(target,items,people) {
    const root = document.createElement("section");
    root.className="cardDesk";
    target.replaceChildren(root);
    const pending = forms.filter(f=>!f.student);
    const linked = new Map(forms.filter(f=>f.student).map(f=>[f.student,f]));
    const button = (key,label)=>'<button type="button" class="ghost-button" data-command="'+key+'">'+label+'</button>';
    root.innerHTML = `<div class="regQR"><img src="${qr(registrationUrl)}" alt="Registration QR"><div>
      <h3>${branch} | Student registration</h3>
      <a href="${registrationUrl}" target="_blank" rel="noopener">Open student form</a>
      ${button("poster","Registration QR PDF")}</div></div>
      <p role="status"></p>`;
    const message = root.querySelector("[role=status]");
    if (!code) {
      root.insertAdjacentHTML("beforeend",'<form class="track-tools"><label>Reception access code<input type="password" autocomplete="off" required></label><button class="primary-button">Verify forms</button></form>');
      root.querySelector("form").onsubmit = async e=>{
        e.preventDefault();
        const field = root.querySelector("input");
        code = field.value.trim();
        field.value="";
        try { forms=await review("list"); if(root.isConnected) render(target,items,people); }
        catch { lock(); message.textContent="Check the reception code, connection and registration SQL."; }
      };
    } else {
      root.insertAdjacentHTML("beforeend",'<div class="track-tools">'+button("pending","Pending verification ("+pending.length+")")+
        button("students","Enrolled students ("+items.length+")")+button("refresh","Refresh")+button("lock","Lock")+'</div><div id="cardList"></div>');
    }
    const list = root.querySelector("#cardList");
    if (list && view==="pending") {
      list.innerHTML="<h3>Pending verification | All batches</h3>"+(pending.map(f=>
        `<article><div><b>${esc(f.name)}</b> | ${esc(f.phone)}<br>${esc(f.course)} | ${esc(new Date(f.submitted).toLocaleDateString("en-IN"))}</div>
          <button class="small-button" data-command="review" data-id="${esc(f.id)}">Review</button></article>`).join("") || "No pending forms");
    } else if (list) {
      list.innerHTML='<div class="track-tools"><label><input type="checkbox" id="allCards"> Select all</label>'+button("print","Selected cards PDF")+'</div>'+
        items.map(l=>`<article><input type="checkbox" value="${esc(l.id)}" aria-label="Select ${esc(l.studentName)}">
          <div><b>${esc(l.studentName)}</b> | ${esc(l.studentId || "-")}<br>${esc(batchName(l) || "Unassigned")} | ${l.feePlan==="monthly"?"Monthly":"Course"} |
          ${linked.has(l.id)?"Verified":"Admission record"}${l.idCardGenerated?" | Issued":""}</div>
          <button class="small-button" data-command="preview" data-id="${esc(l.id)}">ID Card</button></article>`).join("");
      list.querySelector("#allCards").onchange = e=>list.querySelectorAll("article input").forEach(i=>i.checked=e.target.checked);
    }
    async function showCard(l) {
      const form = linked.has(l.id) ? await review("get",linked.get(l.id).id) : {};
      list.innerHTML="<h3>"+esc(l.studentName)+" | "+esc(l.studentId || "-")+"</h3><div class='faces'></div>"+
        '<p>Admission: '+(l.enrolledDate?formatDate(l.enrolledDate):"-")+' | Issue: '+formatDate(day())+'</p>'+
        (form.photo?"":'<label>Photo<input type="file" accept="image/*"></label>')+
        '<div class="track-tools">'+button("students","Back")+button("single","Generate PDF")+'</div>';
      const faces = list.querySelector(".faces");
      preview(faces,l,form);
      const upload = list.querySelector("input");
      if (upload) upload.onchange=async()=>{
        if (!upload.files[0]) return;
        try { form.photo=await cropImageFile(upload.files[0]); preview(faces,l,form); }
        catch { upload.value=""; }
      };
      list.querySelector('[data-command="single"]').onclick=async()=>{
        if (await download([{l,form}])) {
          if (upload && form.photo) l.studentPhoto=form.photo;
          await issue([l]);
        }
      };
    }
    async function verify(id) {
      const form = await review("get",id);
      const matches = people.filter(l=>String(l.phone || "").replace(/\D/g,"").slice(-10)===form.phone);
      list.innerHTML='<h3>Review registration</h3><img class="verifyPhoto" alt="Student" src="'+image(form.photo)+'">'+
        (image(form.signature)?'<img class="verifySign" alt="Signature" src="'+image(form.signature)+'">':"")+
        '<div class="book-detail-grid">'+Object.entries(labels).map(([k,v])=>'<div><span>'+v+'</span><strong>'+esc(form[k] || "-")+'</strong></div>').join("")+'</div>'+
        '<h3>Matching admissions</h3>'+(matches.length?matches.map(l=>
          `<article><div><b>${esc(l.studentName)}</b> | Roll no. ${esc(l.studentId || "-")} | ${esc(l.course)}<br>${esc(batchName(l) || "Unassigned")} | Admission: ${esc(l.enrolledDate || "-")} | Valid until: ${esc(courseExpiry(l) || "-")}</div>
          <button class="primary-button" data-link="${esc(l.id)}">Verify &amp; preview</button></article>`).join(""):"No matching admission. Check student mobile and center.")+
        '<div class="track-tools">'+button("pending","Back")+button("reject","Reject form")+'</div>';
      list.dataset.form=id;
    }
    root.onclick=async event=>{
      const btn=event.target.closest("button");
      if (!btn) return;
      const {command,id,link}=btn.dataset;
      if (command==="poster") {
        const pdf = new window.jspdf.jsPDF();
        pdf.setFontSize(24);
        pdf.text("Competition Club",105,36,{align:"center"});
        pdf.setFontSize(18);
        pdf.text(branch+" Center, Lucknow",105,52,{align:"center"});
        pdf.text("Student ID Registration",105,76,{align:"center"});
        pdf.addImage(qr(registrationUrl),"GIF",34,84,142,142);
        pdf.text("Scan to register",105,240,{align:"center"});
        pdf.save(center+"-registration-QR.pdf");
        return;
      }
      if (!code || !list || command==="single") return;
      btn.disabled=true;
      message.textContent="";
      try {
        if (command==="lock") lock();
        else if (command==="preview") return await showCard(items.find(l=>l.id===id));
        else if (command==="review") return await verify(id);
        else if (link || command==="reject") {
          const l = people.find(l=>l.id===link);
          if (!confirm(link ? "Confirm details for "+l.studentName+" ("+l.studentId+")? "+(linked.has(link)?"Replaces previous form.":"") : "Delete this pending form?")) return;
          await review(link?"verify":"reject",list.dataset.form,link || null);
          forms=await review("list");
          if (link) {
            linked.set(link,forms.find(f=>f.student===link));
            view="students";
            return await showCard(l);
          }
        } else if (command==="refresh") forms=await review("list");
        else if (command==="print") {
          const selected = [...list.querySelectorAll("article input:checked")].map(i=>items.find(l=>l.id===i.value));
          if (!selected.length) return alert("Select at least one student.");
          const records=[];
          for (const l of selected) records.push({l,form:linked.has(l.id)?await review("get",linked.get(l.id).id):{}});
          if (await download(records)) await issue(selected);
          return;
        } else if (command==="students" || command==="pending") view=command;
        else return;
        if (root.isConnected) render(target,items,people);
      } catch { message.textContent="Could not complete. Refresh forms and check connection."; }
      finally { btn.disabled=false; }
    };
  }
  async function verifiedForm(l) {
    if (!code) {
      const value = prompt("Enter this center's reception code for the verified ID photo");
      if (!value) return null;
      code=value.trim();
    }
    try {
      forms=await review("list");
      const linked=forms.find(f=>f.student===l.id);
      if (!linked) return {};
      return await review("get",linked.id);
    } catch {
      lock();
      alert("Unable to load verified form. Check reception code and connection.");
      return null;
    }
  }
  return {register,render,lock,preview,download,issue,verifiedForm};
};
