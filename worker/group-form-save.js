  function formGroup(){
    const form=$('groupForm'),data=Object.fromEntries(new FormData(form)),paxBreakdown=counts(form.elements,paxKeys);
    return {...data,pax:totalOf(paxBreakdown),paxBreakdown,parentId:data.parentId?Number(data.parentId):null,isMain:form.elements.isMain.checked,rooms:counts(form.elements,roomKeys),archived:editing?.archived===true}
  }
  async function submitForm(event){
    event.preventDefault();
    if(geSaving||editing&&!dirty)return;
    const form=$('groupForm'),message=$('formMessage');refreshEditor();
    if(!form.reportValidity())return;
    if(form.elements.guides.required&&!form.elements.guides.value){message.className='message error';message.textContent='Rehber seç.';$('geGuides').open=true;return}
    const body={linkReview:true,group:formGroup(),revision:state.revision,...(editing?{base:geGroupBase}:{})};
    $('geGuides').open=false;
    geSetSaving(true);message.className='message';message.textContent='Grup kaydediliyor…';
    try{
      const result=await api(editing?'/api/groups/'+editing.id:'/api/groups',{method:editing?'PUT':'POST',body:JSON.stringify(body)});
      dirty=false;
      if(!editing){location.href='/gruplar/'+result.group.id+'?duzenle=1';return}
      const plan=collectOperationalPlan();
      editing=result.group;geSourceWarnings(editing);state.revision=result.revision;geGroupBase=geGroupSnapshot(editing);
      if(!planDirty)gePlanBase=gePlanSnapshot(editing.operationalPlan);
      operationPlan=planDirty?plan:JSON.parse(JSON.stringify(editing.operationalPlan||{hotels:[],flights:[],days:[],optionalTours:[]}));
      renderOperationalPlan();
      $('formTrail').textContent=editing.name;$('formLead').textContent=editing.displayName||'';$('formLead').hidden=!editing.displayName;
      renderCosts();renderSales();renderProfit();message.textContent='Grup kaydedildi';geUpdateConflictLink('group',false);
    }catch(error){
      message.className='message error';message.textContent=geErrorText(error);
      geConflict(error);
      if(error.status===409&&!editing&&error.result?.conflict){try{state=await api('/api/groups');refreshEditor();message.textContent='Grup listesi güncellendi. Bilgileriniz korundu; tekrar kaydedin.'}catch{}}
    }finally{geSetSaving(false)}
  }
  async function formBulk(action){if(!editing||geSaving)return;if((dirty||planDirty||costDirty||salesDirty||profitDirty)&&action!=='delete'&&!await askConfirm('Kaydedilmemiş değişiklikler','Bu işlem kaydedilmemiş grup ve plan değişikliklerini bırakır.','Devam et'))return;if(geSaving)return;geSetSaving(true);try{const result=await api('/api/groups/bulk',{method:'POST',body:JSON.stringify({action,ids:[editing.id],revision:state.revision})});dirty=false;planDirty=false;costDirty=false;salesDirty=false;profitDirty=false;state.revision=result.revision;if(result.warning)window.alert(result.warning);location.href='/gruplar'}catch(error){$('formMessage').className='message error';$('formMessage').textContent=error.message;geConflict(error)}finally{geSetSaving(false)}}
