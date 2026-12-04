(()=>{
  const THEMES={
    blue:{primary:'#1455c0',dark:'#073b78',accent:'#ff6b21',soft:'#eaf4ff',soft2:'#d9ebff',paper:'#f7fbff',line:'#a9ccef',success:'#16a34a'},
    pink:{primary:'#ec3f7a',dark:'#7b2cbf',accent:'#ff4f8b',soft:'#fff0f5',soft2:'#ffe0ec',paper:'#fff9fb',line:'#f4b7cf',success:'#16a34a'},
    green:{primary:'#5eae7d',dark:'#236247',accent:'#8bcf99',soft:'#eff9f2',soft2:'#dff2e4',paper:'#fbfefb',line:'#b8dec3',success:'#2f9b59'}
  };
  const state={studentId:'',paymentId:''};
  const tuitionNoticeDefaults={
    phone:'0362975219',
    accountNumber:'0362975219',
    bankName:'VP Bank',
    transferTemplate:'{Học sinh} – Lớp học Thầy Đức – {số buổi} buổi',
    theme:'green'
  };
  const xml=value=>esc(String(value??''));
  const short=(value,max)=>{const text=String(value??'').trim();return text.length>max?text.slice(0,max-1).trim()+'…':text};
  const clock=value=>String(value||'').replace(':','h');
  const posterDay=value=>({2:'Thứ Hai',3:'Thứ Ba',4:'Thứ Tư',5:'Thứ Năm',6:'Thứ Sáu',7:'Thứ Bảy',8:'Chủ Nhật'})[dayCode(value)]||'';
  const fileSlug=value=>String(value||'hoc-sinh').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'').toLowerCase();
  const sameIds=(left,right)=>left.length===right.length&&[...left].sort().every((id,index)=>id===[...right].sort()[index]);

  function noticePayment(paymentId=''){return paymentId?db.paymentTransactions.find(item=>item.id===paymentId):null}
  function noticeSelectedIds(){return[...document.querySelectorAll('#tuitionNoticeSessions input[name="noticeSession"]:checked')].map(input=>input.value)}
  function noticeScheduleRecord(schedule){const parts=timeRangeParts(schedule.time);return{id:`schedule:${schedule.id}`,scheduleId:schedule.id,student:schedule.student,date:schedule.date,time:parts.start,subject:schedule.subject,status:'scheduled',charged:true,unitFee:Number(student(schedule.student).fee)||0,noticeFuture:true}}
  function noticeCandidates(studentId,paymentId=''){const payment=noticePayment(paymentId);if(payment){const exact=paymentExactSessionIds(payment),ids=exact.length?exact:historicalPaymentCoverage(studentId).byPayment[payment.id]?.matchedIds||[],wanted=new Set(ids);return db.attendance.filter(item=>wanted.has(item.id)).sort(paymentRecordSort)}const learned=paymentSelectableRecords(studentId),scheduled=db.schedules.filter(item=>item.student===studentId&&!attendanceForSchedule(item)).map(noticeScheduleRecord);return[...learned,...scheduled].sort(paymentRecordSort)}
  function noticeRecordsByIds(ids){const wanted=new Set(ids);return noticeCandidates(state.studentId,state.paymentId).filter(item=>wanted.has(item.id)).sort(paymentRecordSort)}
  function noticeBounds(records,payment=null){if(records.length){const first=records[0],last=records[records.length-1],firstTime=paymentRecordTimes(first,payment),lastTime=paymentRecordTimes(last,payment);return{startDate:first.date,startTime:firstTime.start,endDate:last.date,endTime:lastTime.end,records}}return{startDate:payment?.periodStart||'',startTime:payment?.periodStartTime||'',endDate:payment?.periodEnd||'',endTime:payment?.periodEndTime||'',records:[]}}
  function noticeDefaultIds(studentId,paymentId=''){
    const payment=noticePayment(paymentId);
    if(payment){
      const exact=paymentExactSessionIds(payment);
      if(exact.length)return exact;
      return historicalPaymentCoverage(studentId).byPayment[payment.id]?.matchedIds||[];
    }
    const records=noticeCandidates(studentId),row=feeRows().find(item=>item.id===studentId),target=Math.max(1,Math.min(Number(row?.cycle)||records.length,Number(row?.unpaidSessions)||records.length));
    return records.slice(0,target).map(item=>item.id);
  }
  function noticeSessionPicker(studentId,paymentId='',selectedIds=[]){
    const selected=new Set(selectedIds),records=noticeCandidates(studentId,paymentId),locked=Boolean(noticePayment(paymentId));
    return records.length?records.map(record=>{
      const schedule=scheduleForAttendance(record),range=schedule?.time||attendanceClock(record.time),fee=Number(record.unitFee)||Number(student(studentId).fee)||0,status=record.noticeFuture?'Chưa học • Đã có trong TKB':statusLabel[record.status]||record.status;
      return `<label class="payment-session-option"><input type="checkbox" name="noticeSession" value="${esc(record.id)}" ${selected.has(record.id)?'checked':''} ${locked?'disabled':''} onchange="renderTuitionNoticePreview()"><span><b>${dateVN(record.date)} • ${esc(range)} • ${esc(record.subject)}</b><span>${locked?'ĐÃ THU • ':''}${esc(status)} • ${money(fee)}${record.status==='makeup'?' • BUỔI HỌC BÙ':''}</span></span></label>`
    }).join(''):'<div class="empty" style="padding:18px">Chưa có buổi đã học hoặc lịch sắp tới phù hợp để tạo phiếu.</div>'
  }
  function noticeSettings(form){return{phone:form.elements.phone.value.trim(),accountNumber:form.elements.accountNumber.value.trim(),bankName:form.elements.bankName.value.trim(),transferTemplate:form.elements.transferTemplate.value.trim(),theme:'green'}}
  function rememberNoticeSettings(form){db.tuitionNoticeSettings={...tuitionNoticeDefaults,...noticeSettings(form)};markCloudDirty();persistLocalDatabase();queueCloudSave()}
  function noticeData(){
    const form=document.getElementById('tuitionNoticeForm');
    if(!form)return null;
    const selectedIds=noticeSelectedIds(),records=noticeRecordsByIds(selectedIds),s=student(state.studentId),payment=noticePayment(state.paymentId),recordTotal=records.reduce((sum,item)=>sum+(Number(item.unitFee)||Number(s.fee)||0),0),amount=payment&&Number(payment.amount)>=0?Number(payment.amount):recordTotal,unit=records.length?amount/records.length:0,bounds=noticeBounds(records,payment),settings=noticeSettings(form),makeup=records.filter(item=>item.status==='makeup').length,future=records.filter(item=>item.noticeFuture).length,template=settings.transferTemplate||tuitionNoticeDefaults.transferTemplate,transferContent=template.replaceAll('{Học sinh}',s.full||s.name).replaceAll('{số buổi}',String(records.length));
    return{student:s,payment,receipt:Boolean(payment),selectedIds,records,amount,unit,bounds,settings,makeup,future,transferContent,theme:'green'}
  }
  function posterRowSvg(record,index,y,theme){
    const times=paymentRecordTimes(record),fill=index%2?'#ffffff':theme.paper,scheduled=Boolean(record.noticeFuture),status=scheduled?'LỊCH':record.status==='makeup'?'BÙ':record.status==='absent'?'PHÍ':'✓',statusSize=scheduled?12:status==='✓'?30:18,statusFill=scheduled||record.status==='makeup'?theme.accent:theme.success;
    return `<g><rect x="50" y="${y}" width="980" height="54" fill="${fill}"/><line x1="50" y1="${y+54}" x2="1030" y2="${y+54}" stroke="${theme.line}"/><text x="95" y="${y+35}" class="row stt">${index+1}</text><text x="215" y="${y+35}" class="row">${xml(dateVN(record.date).replace(/\/\d{4}$/,''))}</text><text x="380" y="${y+35}" class="row">${xml(posterDay(record.date))}</text><text x="550" y="${y+35}" class="row">${xml(clock(times.start||record.time))}</text><text x="780" y="${y+35}" class="row">${xml(short(record.subject,24))}</text><circle cx="980" cy="${y+27}" r="18" fill="${statusFill}"/><text x="980" y="${y+(status==='✓'?38:33)}" text-anchor="middle" fill="#fff" font-size="${statusSize}" font-weight="900">${status}</text></g>`
  }

  // Local QR encoder; no external network requests or student data transmission.
  // Adapted from https://github.com/davidshimjs/qrcodejs (MIT).
  /* The MIT License (MIT)
---------------------
Copyright (c) 2012 davidshimjs

Permission is hereby granted, free of charge,
to any person obtaining a copy of this software and associated documentation files (the "Software"),
to deal in the Software without restriction,
including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense,
and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE. */
  const receiptQrMatrix=(()=>{

	//---------------------------------------------------------------------
	// QRCode for JavaScript
	//
	// Copyright (c) 2009 Kazuhiko Arase
	//
	// URL: http://www.d-project.com/
	//
	// Licensed under the MIT license:
	//   http://www.opensource.org/licenses/mit-license.php
	//
	// The word "QR Code" is registered trademark of 
	// DENSO WAVE INCORPORATED
	//   http://www.denso-wave.com/qrcode/faqpatent-e.html
	//
	//---------------------------------------------------------------------
	function QR8bitByte(data) {
		this.mode = QRMode.MODE_8BIT_BYTE;
		this.data = data;
		this.parsedData = [];

		// Added to support UTF-8 Characters
		for (var i = 0, l = this.data.length; i < l; i++) {
			var byteArray = [];
			var code = this.data.charCodeAt(i);

			if (code > 0x10000) {
				byteArray[0] = 0xF0 | ((code & 0x1C0000) >>> 18);
				byteArray[1] = 0x80 | ((code & 0x3F000) >>> 12);
				byteArray[2] = 0x80 | ((code & 0xFC0) >>> 6);
				byteArray[3] = 0x80 | (code & 0x3F);
			} else if (code > 0x800) {
				byteArray[0] = 0xE0 | ((code & 0xF000) >>> 12);
				byteArray[1] = 0x80 | ((code & 0xFC0) >>> 6);
				byteArray[2] = 0x80 | (code & 0x3F);
			} else if (code > 0x80) {
				byteArray[0] = 0xC0 | ((code & 0x7C0) >>> 6);
				byteArray[1] = 0x80 | (code & 0x3F);
			} else {
				byteArray[0] = code;
			}

			this.parsedData.push(byteArray);
		}

		this.parsedData = Array.prototype.concat.apply([], this.parsedData);

		if (this.parsedData.length != this.data.length) {
			this.parsedData.unshift(191);
			this.parsedData.unshift(187);
			this.parsedData.unshift(239);
		}
	}

	QR8bitByte.prototype = {
		getLength: function (buffer) {
			return this.parsedData.length;
		},
		write: function (buffer) {
			for (var i = 0, l = this.parsedData.length; i < l; i++) {
				buffer.put(this.parsedData[i], 8);
			}
		}
	};

	function QRCodeModel(typeNumber, errorCorrectLevel) {
		this.typeNumber = typeNumber;
		this.errorCorrectLevel = errorCorrectLevel;
		this.modules = null;
		this.moduleCount = 0;
		this.dataCache = null;
		this.dataList = [];
	}

	QRCodeModel.prototype={addData:function(data){var newData=new QR8bitByte(data);this.dataList.push(newData);this.dataCache=null;},isDark:function(row,col){if(row<0||this.moduleCount<=row||col<0||this.moduleCount<=col){throw new Error(row+","+col);}
	return this.modules[row][col];},getModuleCount:function(){return this.moduleCount;},make:function(){this.makeImpl(false,this.getBestMaskPattern());},makeImpl:function(test,maskPattern){this.moduleCount=this.typeNumber*4+17;this.modules=new Array(this.moduleCount);for(var row=0;row<this.moduleCount;row++){this.modules[row]=new Array(this.moduleCount);for(var col=0;col<this.moduleCount;col++){this.modules[row][col]=null;}}
	this.setupPositionProbePattern(0,0);this.setupPositionProbePattern(this.moduleCount-7,0);this.setupPositionProbePattern(0,this.moduleCount-7);this.setupPositionAdjustPattern();this.setupTimingPattern();this.setupTypeInfo(test,maskPattern);if(this.typeNumber>=7){this.setupTypeNumber(test);}
	if(this.dataCache==null){this.dataCache=QRCodeModel.createData(this.typeNumber,this.errorCorrectLevel,this.dataList);}
	this.mapData(this.dataCache,maskPattern);},setupPositionProbePattern:function(row,col){for(var r=-1;r<=7;r++){if(row+r<=-1||this.moduleCount<=row+r)continue;for(var c=-1;c<=7;c++){if(col+c<=-1||this.moduleCount<=col+c)continue;if((0<=r&&r<=6&&(c==0||c==6))||(0<=c&&c<=6&&(r==0||r==6))||(2<=r&&r<=4&&2<=c&&c<=4)){this.modules[row+r][col+c]=true;}else{this.modules[row+r][col+c]=false;}}}},getBestMaskPattern:function(){var minLostPoint=0;var pattern=0;for(var i=0;i<8;i++){this.makeImpl(true,i);var lostPoint=QRUtil.getLostPoint(this);if(i==0||minLostPoint>lostPoint){minLostPoint=lostPoint;pattern=i;}}
	return pattern;},createMovieClip:function(target_mc,instance_name,depth){var qr_mc=target_mc.createEmptyMovieClip(instance_name,depth);var cs=1;this.make();for(var row=0;row<this.modules.length;row++){var y=row*cs;for(var col=0;col<this.modules[row].length;col++){var x=col*cs;var dark=this.modules[row][col];if(dark){qr_mc.beginFill(0,100);qr_mc.moveTo(x,y);qr_mc.lineTo(x+cs,y);qr_mc.lineTo(x+cs,y+cs);qr_mc.lineTo(x,y+cs);qr_mc.endFill();}}}
	return qr_mc;},setupTimingPattern:function(){for(var r=8;r<this.moduleCount-8;r++){if(this.modules[r][6]!=null){continue;}
	this.modules[r][6]=(r%2==0);}
	for(var c=8;c<this.moduleCount-8;c++){if(this.modules[6][c]!=null){continue;}
	this.modules[6][c]=(c%2==0);}},setupPositionAdjustPattern:function(){var pos=QRUtil.getPatternPosition(this.typeNumber);for(var i=0;i<pos.length;i++){for(var j=0;j<pos.length;j++){var row=pos[i];var col=pos[j];if(this.modules[row][col]!=null){continue;}
	for(var r=-2;r<=2;r++){for(var c=-2;c<=2;c++){if(r==-2||r==2||c==-2||c==2||(r==0&&c==0)){this.modules[row+r][col+c]=true;}else{this.modules[row+r][col+c]=false;}}}}}},setupTypeNumber:function(test){var bits=QRUtil.getBCHTypeNumber(this.typeNumber);for(var i=0;i<18;i++){var mod=(!test&&((bits>>i)&1)==1);this.modules[Math.floor(i/3)][i%3+this.moduleCount-8-3]=mod;}
	for(var i=0;i<18;i++){var mod=(!test&&((bits>>i)&1)==1);this.modules[i%3+this.moduleCount-8-3][Math.floor(i/3)]=mod;}},setupTypeInfo:function(test,maskPattern){var data=(this.errorCorrectLevel<<3)|maskPattern;var bits=QRUtil.getBCHTypeInfo(data);for(var i=0;i<15;i++){var mod=(!test&&((bits>>i)&1)==1);if(i<6){this.modules[i][8]=mod;}else if(i<8){this.modules[i+1][8]=mod;}else{this.modules[this.moduleCount-15+i][8]=mod;}}
	for(var i=0;i<15;i++){var mod=(!test&&((bits>>i)&1)==1);if(i<8){this.modules[8][this.moduleCount-i-1]=mod;}else if(i<9){this.modules[8][15-i-1+1]=mod;}else{this.modules[8][15-i-1]=mod;}}
	this.modules[this.moduleCount-8][8]=(!test);},mapData:function(data,maskPattern){var inc=-1;var row=this.moduleCount-1;var bitIndex=7;var byteIndex=0;for(var col=this.moduleCount-1;col>0;col-=2){if(col==6)col--;while(true){for(var c=0;c<2;c++){if(this.modules[row][col-c]==null){var dark=false;if(byteIndex<data.length){dark=(((data[byteIndex]>>>bitIndex)&1)==1);}
	var mask=QRUtil.getMask(maskPattern,row,col-c);if(mask){dark=!dark;}
	this.modules[row][col-c]=dark;bitIndex--;if(bitIndex==-1){byteIndex++;bitIndex=7;}}}
	row+=inc;if(row<0||this.moduleCount<=row){row-=inc;inc=-inc;break;}}}}};QRCodeModel.PAD0=0xEC;QRCodeModel.PAD1=0x11;QRCodeModel.createData=function(typeNumber,errorCorrectLevel,dataList){var rsBlocks=QRRSBlock.getRSBlocks(typeNumber,errorCorrectLevel);var buffer=new QRBitBuffer();for(var i=0;i<dataList.length;i++){var data=dataList[i];buffer.put(data.mode,4);buffer.put(data.getLength(),QRUtil.getLengthInBits(data.mode,typeNumber));data.write(buffer);}
	var totalDataCount=0;for(var i=0;i<rsBlocks.length;i++){totalDataCount+=rsBlocks[i].dataCount;}
	if(buffer.getLengthInBits()>totalDataCount*8){throw new Error("code length overflow. ("
	+buffer.getLengthInBits()
	+">"
	+totalDataCount*8
	+")");}
	if(buffer.getLengthInBits()+4<=totalDataCount*8){buffer.put(0,4);}
	while(buffer.getLengthInBits()%8!=0){buffer.putBit(false);}
	while(true){if(buffer.getLengthInBits()>=totalDataCount*8){break;}
	buffer.put(QRCodeModel.PAD0,8);if(buffer.getLengthInBits()>=totalDataCount*8){break;}
	buffer.put(QRCodeModel.PAD1,8);}
	return QRCodeModel.createBytes(buffer,rsBlocks);};QRCodeModel.createBytes=function(buffer,rsBlocks){var offset=0;var maxDcCount=0;var maxEcCount=0;var dcdata=new Array(rsBlocks.length);var ecdata=new Array(rsBlocks.length);for(var r=0;r<rsBlocks.length;r++){var dcCount=rsBlocks[r].dataCount;var ecCount=rsBlocks[r].totalCount-dcCount;maxDcCount=Math.max(maxDcCount,dcCount);maxEcCount=Math.max(maxEcCount,ecCount);dcdata[r]=new Array(dcCount);for(var i=0;i<dcdata[r].length;i++){dcdata[r][i]=0xff&buffer.buffer[i+offset];}
	offset+=dcCount;var rsPoly=QRUtil.getErrorCorrectPolynomial(ecCount);var rawPoly=new QRPolynomial(dcdata[r],rsPoly.getLength()-1);var modPoly=rawPoly.mod(rsPoly);ecdata[r]=new Array(rsPoly.getLength()-1);for(var i=0;i<ecdata[r].length;i++){var modIndex=i+modPoly.getLength()-ecdata[r].length;ecdata[r][i]=(modIndex>=0)?modPoly.get(modIndex):0;}}
	var totalCodeCount=0;for(var i=0;i<rsBlocks.length;i++){totalCodeCount+=rsBlocks[i].totalCount;}
	var data=new Array(totalCodeCount);var index=0;for(var i=0;i<maxDcCount;i++){for(var r=0;r<rsBlocks.length;r++){if(i<dcdata[r].length){data[index++]=dcdata[r][i];}}}
	for(var i=0;i<maxEcCount;i++){for(var r=0;r<rsBlocks.length;r++){if(i<ecdata[r].length){data[index++]=ecdata[r][i];}}}
	return data;};var QRMode={MODE_NUMBER:1<<0,MODE_ALPHA_NUM:1<<1,MODE_8BIT_BYTE:1<<2,MODE_KANJI:1<<3};var QRErrorCorrectLevel={L:1,M:0,Q:3,H:2};var QRMaskPattern={PATTERN000:0,PATTERN001:1,PATTERN010:2,PATTERN011:3,PATTERN100:4,PATTERN101:5,PATTERN110:6,PATTERN111:7};var QRUtil={PATTERN_POSITION_TABLE:[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]],G15:(1<<10)|(1<<8)|(1<<5)|(1<<4)|(1<<2)|(1<<1)|(1<<0),G18:(1<<12)|(1<<11)|(1<<10)|(1<<9)|(1<<8)|(1<<5)|(1<<2)|(1<<0),G15_MASK:(1<<14)|(1<<12)|(1<<10)|(1<<4)|(1<<1),getBCHTypeInfo:function(data){var d=data<<10;while(QRUtil.getBCHDigit(d)-QRUtil.getBCHDigit(QRUtil.G15)>=0){d^=(QRUtil.G15<<(QRUtil.getBCHDigit(d)-QRUtil.getBCHDigit(QRUtil.G15)));}
	return((data<<10)|d)^QRUtil.G15_MASK;},getBCHTypeNumber:function(data){var d=data<<12;while(QRUtil.getBCHDigit(d)-QRUtil.getBCHDigit(QRUtil.G18)>=0){d^=(QRUtil.G18<<(QRUtil.getBCHDigit(d)-QRUtil.getBCHDigit(QRUtil.G18)));}
	return(data<<12)|d;},getBCHDigit:function(data){var digit=0;while(data!=0){digit++;data>>>=1;}
	return digit;},getPatternPosition:function(typeNumber){return QRUtil.PATTERN_POSITION_TABLE[typeNumber-1];},getMask:function(maskPattern,i,j){switch(maskPattern){case QRMaskPattern.PATTERN000:return(i+j)%2==0;case QRMaskPattern.PATTERN001:return i%2==0;case QRMaskPattern.PATTERN010:return j%3==0;case QRMaskPattern.PATTERN011:return(i+j)%3==0;case QRMaskPattern.PATTERN100:return(Math.floor(i/2)+Math.floor(j/3))%2==0;case QRMaskPattern.PATTERN101:return(i*j)%2+(i*j)%3==0;case QRMaskPattern.PATTERN110:return((i*j)%2+(i*j)%3)%2==0;case QRMaskPattern.PATTERN111:return((i*j)%3+(i+j)%2)%2==0;default:throw new Error("bad maskPattern:"+maskPattern);}},getErrorCorrectPolynomial:function(errorCorrectLength){var a=new QRPolynomial([1],0);for(var i=0;i<errorCorrectLength;i++){a=a.multiply(new QRPolynomial([1,QRMath.gexp(i)],0));}
	return a;},getLengthInBits:function(mode,type){if(1<=type&&type<10){switch(mode){case QRMode.MODE_NUMBER:return 10;case QRMode.MODE_ALPHA_NUM:return 9;case QRMode.MODE_8BIT_BYTE:return 8;case QRMode.MODE_KANJI:return 8;default:throw new Error("mode:"+mode);}}else if(type<27){switch(mode){case QRMode.MODE_NUMBER:return 12;case QRMode.MODE_ALPHA_NUM:return 11;case QRMode.MODE_8BIT_BYTE:return 16;case QRMode.MODE_KANJI:return 10;default:throw new Error("mode:"+mode);}}else if(type<41){switch(mode){case QRMode.MODE_NUMBER:return 14;case QRMode.MODE_ALPHA_NUM:return 13;case QRMode.MODE_8BIT_BYTE:return 16;case QRMode.MODE_KANJI:return 12;default:throw new Error("mode:"+mode);}}else{throw new Error("type:"+type);}},getLostPoint:function(qrCode){var moduleCount=qrCode.getModuleCount();var lostPoint=0;for(var row=0;row<moduleCount;row++){for(var col=0;col<moduleCount;col++){var sameCount=0;var dark=qrCode.isDark(row,col);for(var r=-1;r<=1;r++){if(row+r<0||moduleCount<=row+r){continue;}
	for(var c=-1;c<=1;c++){if(col+c<0||moduleCount<=col+c){continue;}
	if(r==0&&c==0){continue;}
	if(dark==qrCode.isDark(row+r,col+c)){sameCount++;}}}
	if(sameCount>5){lostPoint+=(3+sameCount-5);}}}
	for(var row=0;row<moduleCount-1;row++){for(var col=0;col<moduleCount-1;col++){var count=0;if(qrCode.isDark(row,col))count++;if(qrCode.isDark(row+1,col))count++;if(qrCode.isDark(row,col+1))count++;if(qrCode.isDark(row+1,col+1))count++;if(count==0||count==4){lostPoint+=3;}}}
	for(var row=0;row<moduleCount;row++){for(var col=0;col<moduleCount-6;col++){if(qrCode.isDark(row,col)&&!qrCode.isDark(row,col+1)&&qrCode.isDark(row,col+2)&&qrCode.isDark(row,col+3)&&qrCode.isDark(row,col+4)&&!qrCode.isDark(row,col+5)&&qrCode.isDark(row,col+6)){lostPoint+=40;}}}
	for(var col=0;col<moduleCount;col++){for(var row=0;row<moduleCount-6;row++){if(qrCode.isDark(row,col)&&!qrCode.isDark(row+1,col)&&qrCode.isDark(row+2,col)&&qrCode.isDark(row+3,col)&&qrCode.isDark(row+4,col)&&!qrCode.isDark(row+5,col)&&qrCode.isDark(row+6,col)){lostPoint+=40;}}}
	var darkCount=0;for(var col=0;col<moduleCount;col++){for(var row=0;row<moduleCount;row++){if(qrCode.isDark(row,col)){darkCount++;}}}
	var ratio=Math.abs(100*darkCount/moduleCount/moduleCount-50)/5;lostPoint+=ratio*10;return lostPoint;}};var QRMath={glog:function(n){if(n<1){throw new Error("glog("+n+")");}
	return QRMath.LOG_TABLE[n];},gexp:function(n){while(n<0){n+=255;}
	while(n>=256){n-=255;}
	return QRMath.EXP_TABLE[n];},EXP_TABLE:new Array(256),LOG_TABLE:new Array(256)};for(var i=0;i<8;i++){QRMath.EXP_TABLE[i]=1<<i;}
	for(var i=8;i<256;i++){QRMath.EXP_TABLE[i]=QRMath.EXP_TABLE[i-4]^QRMath.EXP_TABLE[i-5]^QRMath.EXP_TABLE[i-6]^QRMath.EXP_TABLE[i-8];}
	for(var i=0;i<255;i++){QRMath.LOG_TABLE[QRMath.EXP_TABLE[i]]=i;}
	function QRPolynomial(num,shift){if(num.length==undefined){throw new Error(num.length+"/"+shift);}
	var offset=0;while(offset<num.length&&num[offset]==0){offset++;}
	this.num=new Array(num.length-offset+shift);for(var i=0;i<num.length-offset;i++){this.num[i]=num[i+offset];}}
	QRPolynomial.prototype={get:function(index){return this.num[index];},getLength:function(){return this.num.length;},multiply:function(e){var num=new Array(this.getLength()+e.getLength()-1);for(var i=0;i<this.getLength();i++){for(var j=0;j<e.getLength();j++){num[i+j]^=QRMath.gexp(QRMath.glog(this.get(i))+QRMath.glog(e.get(j)));}}
	return new QRPolynomial(num,0);},mod:function(e){if(this.getLength()-e.getLength()<0){return this;}
	var ratio=QRMath.glog(this.get(0))-QRMath.glog(e.get(0));var num=new Array(this.getLength());for(var i=0;i<this.getLength();i++){num[i]=this.get(i);}
	for(var i=0;i<e.getLength();i++){num[i]^=QRMath.gexp(QRMath.glog(e.get(i))+ratio);}
	return new QRPolynomial(num,0).mod(e);}};function QRRSBlock(totalCount,dataCount){this.totalCount=totalCount;this.dataCount=dataCount;}
	QRRSBlock.RS_BLOCK_TABLE=[[1,26,19],[1,26,16],[1,26,13],[1,26,9],[1,44,34],[1,44,28],[1,44,22],[1,44,16],[1,70,55],[1,70,44],[2,35,17],[2,35,13],[1,100,80],[2,50,32],[2,50,24],[4,25,9],[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12],[2,86,68],[4,43,27],[4,43,19],[4,43,15],[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14],[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15],[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13],[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16],[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13],[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15],[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12],[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13],[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12],[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16],[1,135,107,5,136,108],[10,74,46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15],[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15],[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,48,22],[9,39,13,16,40,14],[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16],[4,144,116,4,145,117],[17,68,42],[17,50,22,6,51,23],[19,46,16,6,47,17],[2,139,111,7,140,112],[17,74,46],[7,54,24,16,55,25],[34,37,13],[4,151,121,5,152,122],[4,75,47,14,76,48],[11,54,24,14,55,25],[16,45,15,14,46,16],[6,147,117,4,148,118],[6,73,45,14,74,46],[11,54,24,16,55,25],[30,46,16,2,47,17],[8,132,106,4,133,107],[8,75,47,13,76,48],[7,54,24,22,55,25],[22,45,15,13,46,16],[10,142,114,2,143,115],[19,74,46,4,75,47],[28,50,22,6,51,23],[33,46,16,4,47,17],[8,152,122,4,153,123],[22,73,45,3,74,46],[8,53,23,26,54,24],[12,45,15,28,46,16],[3,147,117,10,148,118],[3,73,45,23,74,46],[4,54,24,31,55,25],[11,45,15,31,46,16],[7,146,116,7,147,117],[21,73,45,7,74,46],[1,53,23,37,54,24],[19,45,15,26,46,16],[5,145,115,10,146,116],[19,75,47,10,76,48],[15,54,24,25,55,25],[23,45,15,25,46,16],[13,145,115,3,146,116],[2,74,46,29,75,47],[42,54,24,1,55,25],[23,45,15,28,46,16],[17,145,115],[10,74,46,23,75,47],[10,54,24,35,55,25],[19,45,15,35,46,16],[17,145,115,1,146,116],[14,74,46,21,75,47],[29,54,24,19,55,25],[11,45,15,46,46,16],[13,145,115,6,146,116],[14,74,46,23,75,47],[44,54,24,7,55,25],[59,46,16,1,47,17],[12,151,121,7,152,122],[12,75,47,26,76,48],[39,54,24,14,55,25],[22,45,15,41,46,16],[6,151,121,14,152,122],[6,75,47,34,76,48],[46,54,24,10,55,25],[2,45,15,64,46,16],[17,152,122,4,153,123],[29,74,46,14,75,47],[49,54,24,10,55,25],[24,45,15,46,46,16],[4,152,122,18,153,123],[13,74,46,32,75,47],[48,54,24,14,55,25],[42,45,15,32,46,16],[20,147,117,4,148,118],[40,75,47,7,76,48],[43,54,24,22,55,25],[10,45,15,67,46,16],[19,148,118,6,149,119],[18,75,47,31,76,48],[34,54,24,34,55,25],[20,45,15,61,46,16]];QRRSBlock.getRSBlocks=function(typeNumber,errorCorrectLevel){var rsBlock=QRRSBlock.getRsBlockTable(typeNumber,errorCorrectLevel);if(rsBlock==undefined){throw new Error("bad rs block @ typeNumber:"+typeNumber+"/errorCorrectLevel:"+errorCorrectLevel);}
	var length=rsBlock.length/3;var list=[];for(var i=0;i<length;i++){var count=rsBlock[i*3+0];var totalCount=rsBlock[i*3+1];var dataCount=rsBlock[i*3+2];for(var j=0;j<count;j++){list.push(new QRRSBlock(totalCount,dataCount));}}
	return list;};QRRSBlock.getRsBlockTable=function(typeNumber,errorCorrectLevel){switch(errorCorrectLevel){case QRErrorCorrectLevel.L:return QRRSBlock.RS_BLOCK_TABLE[(typeNumber-1)*4+0];case QRErrorCorrectLevel.M:return QRRSBlock.RS_BLOCK_TABLE[(typeNumber-1)*4+1];case QRErrorCorrectLevel.Q:return QRRSBlock.RS_BLOCK_TABLE[(typeNumber-1)*4+2];case QRErrorCorrectLevel.H:return QRRSBlock.RS_BLOCK_TABLE[(typeNumber-1)*4+3];default:return undefined;}};function QRBitBuffer(){this.buffer=[];this.length=0;}
	QRBitBuffer.prototype={get:function(index){var bufIndex=Math.floor(index/8);return((this.buffer[bufIndex]>>>(7-index%8))&1)==1;},put:function(num,length){for(var i=0;i<length;i++){this.putBit(((num>>>(length-i-1))&1)==1);}},getLengthInBits:function(){return this.length;},putBit:function(bit){var bufIndex=Math.floor(this.length/8);if(this.buffer.length<=bufIndex){this.buffer.push(0);}
	if(bit){this.buffer[bufIndex]|=(0x80>>>(this.length%8));}
	this.length++;}};var QRCodeLimitLength=[[17,14,11,7],[32,26,20,14],[53,42,32,24],[78,62,46,34],[106,84,60,44],[134,106,74,58],[154,122,86,64],[192,152,108,84],[230,180,130,98],[271,213,151,119],[321,251,177,137],[367,287,203,155],[425,331,241,177],[458,362,258,194],[520,412,292,220],[586,450,322,250],[644,504,364,280],[718,560,394,310],[792,624,442,338],[858,666,482,382],[929,711,509,403],[1003,779,565,439],[1091,857,611,461],[1171,911,661,511],[1273,997,715,535],[1367,1059,751,593],[1465,1125,805,625],[1528,1190,868,658],[1628,1264,908,698],[1732,1370,982,742],[1840,1452,1030,790],[1952,1538,1112,842],[2068,1628,1168,898],[2188,1722,1228,958],[2303,1809,1283,983],[2431,1911,1351,1051],[2563,1989,1423,1093],[2699,2099,1499,1139],[2809,2213,1579,1219],[2953,2331,1663,1273]];
	
	
    return payload=>{
      const version=QRCodeLimitLength.findIndex(row=>payload.length<=row[1])+1;
      if(!version||!/^[\x20-\x7e]+$/.test(payload))throw new Error('Invalid QR data');
      const model=new QRCodeModel(version,QRErrorCorrectLevel.M);
      model.addData(payload);model.make();return model.modules;
    };
  })();
  const receiptQrAscii=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,m=>m==='Đ'?'D':'d').toUpperCase().replace(/[^A-Z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
  function receiptQrTlv(id,value){const s=String(value);if(s.length>99||!/^[\x20-\x7e]*$/.test(s))throw new Error('Invalid VietQR field');return id+String(s.length).padStart(2,'0')+s}
  function receiptQrCrc(value){let crc=0xffff;for(const ch of value){crc^=ch.charCodeAt(0)<<8;for(let i=0;i<8;i++)crc=((crc&0x8000)?(crc<<1)^0x1021:crc<<1)&0xffff}return crc.toString(16).toUpperCase().padStart(4,'0')}
  function receiptQrPayload(account,amount,note){
    const tlv=receiptQrTlv,beneficiary=tlv('00','970432')+tlv('01',account);
    const merchant=tlv('00','A000000727')+tlv('01',beneficiary)+tlv('02','QRIBFTTA');
    const body=tlv('00','01')+tlv('01',amount?'12':'11')+tlv('38',merchant)+tlv('53','704')+(amount?tlv('54',String(amount)):'')+tlv('58','VN')+(note?tlv('62',tlv('08',note)):'')+'6304';
    return body+receiptQrCrc(body);
  }
  function receiptQrInfo(data){
    if(data.receipt)return null;
    // Only the beneficiary in the supplied, decoded bank QR is verified.
    const bank=receiptQrAscii(data.settings.bankName).replace(/ /g,''),account=String(data.settings.accountNumber||'').trim();
    if(bank!=='VPBANK'||account!==tuitionNoticeDefaults.accountNumber||!Number.isSafeInteger(data.amount)||data.amount<=0||String(data.amount).length>13)return null;
    const name=receiptQrAscii(data.student.full||data.student.name),suffix=' '+data.records.length+'B';
    const isDefault=!data.settings.transferTemplate||data.settings.transferTemplate===tuitionNoticeDefaults.transferTemplate;
    const note=isDefault?(name.slice(0,25-suffix.length).trim()+suffix).trim():receiptQrAscii(data.transferContent).slice(0,25).trim();
    if(!note)return null;
    const payload=receiptQrPayload(account,data.amount,note);
    return {payload,note,owner:'LE HUU DUC',matrix:receiptQrMatrix(payload)};
  }
  function receiptQrSvg(qr,x,y,maxSize){
    const n=qr.matrix.length,step=Math.floor(maxSize/(n+8)),size=(n+8)*step,left=x+Math.floor((maxSize-size)/2),top=y+Math.floor((maxSize-size)/2);
    let path='';
    qr.matrix.forEach((row,r)=>row.forEach((dark,col)=>{if(dark)path+='M'+((col+4)*step)+' '+((r+4)*step)+'h'+step+'v'+step+'h-'+step+'z'}));
    return '<g aria-label="VietQR chuyển khoản" transform="translate('+left+' '+top+')"><rect width="'+size+'" height="'+size+'" fill="#fff"/><path d="'+path+'" fill="#000" shape-rendering="crispEdges"/></g>';
  }
  function receiptQrPaymentBlock(qr,data,theme,bankTitleY,bankBoxY,totalLabel){
    return `<g><rect x="342" y="${bankTitleY}" width="396" height="48" rx="20" fill="${theme.dark}"/><text x="540" y="${bankTitleY+30}" class="head" style="font-size:22px">HƯỚNG DẪN NỘP HỌC PHÍ</text><rect x="60" y="${bankBoxY}" width="960" height="408" rx="24" fill="#fff" stroke="${theme.primary}" stroke-width="3"/>
    ${receiptQrSvg(qr,78,bankBoxY+12,344)}
    <text x="250" y="${bankBoxY+380}" class="title" style="font-size:19px;fill:${theme.dark}">QUÉT VIETQR ĐỂ CHUYỂN KHOẢN</text>
    <line x1="440" y1="${bankBoxY+24}" x2="440" y2="${bankBoxY+384}" stroke="${theme.line}" stroke-width="2"/>
    <text x="465" y="${bankBoxY+40}" class="label" style="font-size:18px">SỐ TIỀN CHUYỂN KHOẢN</text>
    <text x="465" y="${bankBoxY+79}" class="value" style="font-size:37px;fill:${theme.dark}">${xml(totalLabel)}</text>
    <rect x="462" y="${bankBoxY+97}" width="530" height="74" rx="12" fill="${theme.soft}"/>
    <text x="475" y="${bankBoxY+122}" class="label" style="font-size:16px">NỘI DUNG CHUYỂN KHOẢN</text>
    <text x="475" y="${bankBoxY+151}" class="value" style="font-size:23px;fill:${theme.dark}">${xml(qr.note)}</text>
    <text x="465" y="${bankBoxY+198}" class="label" style="font-size:17px">NGÂN HÀNG</text><text x="465" y="${bankBoxY+226}" class="value" style="font-size:26px">VPBank</text>
    <text x="730" y="${bankBoxY+198}" class="label" style="font-size:17px">SỐ TÀI KHOẢN</text><text x="730" y="${bankBoxY+226}" class="value" style="font-size:26px">${xml(data.settings.accountNumber.trim())}</text>
    <line x1="465" y1="${bankBoxY+243}" x2="990" y2="${bankBoxY+243}" stroke="${theme.line}" stroke-dasharray="6 5"/>
    <text x="465" y="${bankBoxY+273}" class="label" style="font-size:17px">CHỦ TÀI KHOẢN</text><text x="465" y="${bankBoxY+303}" class="value" style="font-size:26px">${xml(qr.owner)}</text>
    <text x="465" y="${bankBoxY+333}" class="label" style="font-size:17px">SỐ ĐIỆN THOẠI (Zalo)</text><text x="465" y="${bankBoxY+361}" class="value" style="font-size:23px">${xml(short(data.settings.phone||'Chưa nhập',28))}</text>
    <text x="465" y="${bankBoxY+389}" class="small" style="font-size:15px">Vui lòng kiểm tra người nhận trước khi chuyển tiền.</text></g>`;
  }

  function tuitionPosterSvg(data){
    let qr=null;try{qr=receiptQrInfo(data)}catch(error){console.warn('Không tạo được VietQR:',error)}
    const theme=THEMES[data.theme]||THEMES.green,rowsY=496,rowHeight=54,rowsEnd=rowsY+data.records.length*rowHeight,periodY=rowsEnd+18,feeTitleY=periodY+82,feeBoxY=feeTitleY+48,bankTitleY=feeBoxY+174,bankBoxY=bankTitleY+48,footerY=bankBoxY+(qr?434:220),height=footerY+118,period=data.bounds.startDate?`Từ ${data.bounds.startTime} • ${dateVN(data.bounds.startDate)} đến ${data.bounds.endTime} • ${dateVN(data.bounds.endDate)}`:'Chưa xác định đủ mốc giờ và ngày',unitLabel=money(data.unit),totalLabel=money(data.amount),s=data.student,studentName=short(s.full||s.name,34),studentNameSize=studentName.length>29?13:studentName.length>24?14:studentName.length>18?15:25;
    const rowSvg=data.records.map((record,index)=>posterRowSvg(record,index,rowsY+index*rowHeight,theme)).join('');
    const receiptTitle=data.receipt?'PHIẾU THU HỌC PHÍ':'LỊCH HỌC & HỌC PHÍ';
    const feeHeading=data.receipt?`ĐÃ THU ${data.records.length} BUỔI`:`HỌC PHÍ LỚP ${data.records.length} BUỔI`;
    const totalCaption=data.receipt?'SỐ TIỀN ĐÃ THU':'TỔNG HỌC PHÍ';
    const receiptBlock=`<g><rect x="342" y="${bankTitleY}" width="396" height="48" rx="20" fill="${theme.dark}"/><text x="540" y="${bankTitleY+30}" class="head" style="font-size:22px">XÁC NHẬN THANH TOÁN</text><rect x="60" y="${bankBoxY}" width="960" height="195" rx="24" fill="#fff" stroke="${theme.primary}" stroke-width="3"/><text x="95" y="${bankBoxY+48}" class="label">ĐÃ NHẬN ĐỦ HỌC PHÍ:</text><text x="420" y="${bankBoxY+48}" class="value" font-size="28">${xml(totalLabel)}</text><text x="95" y="${bankBoxY+91}" class="label" font-size="17">NGÀY THU:</text><text x="245" y="${bankBoxY+91}" class="value" font-size="23">${xml(dateVN(data.payment?.date))}</text><text x="570" y="${bankBoxY+91}" class="label" font-size="17">MÃ PHIẾU:</text><text x="735" y="${bankBoxY+91}" class="value" font-size="21">${xml(short(String(data.payment?.id||'').toUpperCase(),18))}</text><line x1="90" y1="${bankBoxY+112}" x2="990" y2="${bankBoxY+112}" stroke="${theme.line}" stroke-dasharray="7 6"/><text x="95" y="${bankBoxY+153}" class="label" font-size="17">GHI CHÚ:</text><text x="245" y="${bankBoxY+153}" class="small" font-size="20">${xml(short(data.payment?.note||'Đã nhận học phí.',58))}</text></g>`;
    const forecastBlock=`<g><rect x="342" y="${bankTitleY}" width="396" height="48" rx="20" fill="${theme.dark}"/><text x="540" y="${bankTitleY+30}" class="head" style="font-size:22px">HƯỚNG DẪN NỘP HỌC PHÍ</text><rect x="60" y="${bankBoxY}" width="960" height="195" rx="24" fill="#fff" stroke="${theme.primary}" stroke-width="3"/><text x="95" y="${bankBoxY+40}" class="label">NỘI DUNG CHUYỂN KHOẢN:</text><text x="95" y="${bankBoxY+70}" class="value" font-size="13" fill="${theme.dark}">${xml(short(data.transferContent,76))}</text><line x1="90" y1="${bankBoxY+90}" x2="990" y2="${bankBoxY+90}" stroke="${theme.line}" stroke-dasharray="7 6"/><text x="95" y="${bankBoxY+122}" class="label" font-size="13">SỐ ĐIỆN THOẠI (Zalo)</text><text x="95" y="${bankBoxY+158}" class="value" font-size="19">${xml(data.settings.phone||'Chưa nhập')}</text><text x="420" y="${bankBoxY+122}" class="label" font-size="13">SỐ TÀI KHOẢN (STK)</text><text x="420" y="${bankBoxY+158}" class="value" font-size="19">${xml(data.settings.accountNumber||'Chưa nhập')}</text><text x="760" y="${bankBoxY+122}" class="label" font-size="13">NGÂN HÀNG</text><text x="760" y="${bankBoxY+158}" class="value" font-size="19">${xml(data.settings.bankName||'Chưa nhập')}</text></g>`;
    const settlementBlock=data.receipt?receiptBlock:qr?receiptQrPaymentBlock(qr,data,theme,bankTitleY,bankBoxY,totalLabel):forecastBlock;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="${height}" viewBox="0 0 1080 ${height}" role="img" aria-label="Phiếu lịch học và học phí của ${xml(s.full||s.name)}">
      <defs>
        <linearGradient id="posterBg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${theme.paper}"/><stop offset=".55" stop-color="#fff"/><stop offset="1" stop-color="${theme.soft}"/></linearGradient>
        <linearGradient id="posterHead" x1="0" y1="0" x2="1" y2="0"><stop stop-color="${theme.dark}"/><stop offset=".56" stop-color="${theme.primary}"/><stop offset="1" stop-color="${theme.accent}"/></linearGradient>
        <linearGradient id="posterFee" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="${theme.soft}"/></linearGradient>
        <pattern id="posterDots" width="36" height="36" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2" fill="${theme.primary}" opacity=".08"/></pattern>
        <filter id="posterShadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="${theme.dark}" flood-opacity=".16"/></filter>
        <style>.title{font-family:Arial,'Segoe UI',sans-serif;font-weight:900;text-anchor:middle;letter-spacing:1px}.label{font-family:Arial,'Segoe UI',sans-serif;font-size:20px;font-weight:800;fill:${theme.dark}}.value{font-family:Arial,'Segoe UI',sans-serif;font-size:31px;font-weight:900;fill:${theme.primary}}.head{font-family:Arial,'Segoe UI',sans-serif;font-size:22px;font-weight:900;fill:#fff;text-anchor:middle}.row{font-family:Arial,'Segoe UI',sans-serif;font-size:22px;font-weight:650;fill:#15243a;text-anchor:middle}.stt{font-weight:900;fill:${theme.primary}}.small{font-family:Arial,'Segoe UI',sans-serif;font-size:18px;fill:#44546a}.money{font-family:Arial,'Segoe UI',sans-serif;font-weight:900;text-anchor:middle}</style>
      </defs>
      <rect width="1080" height="${height}" fill="url(#posterBg)"/><rect width="1080" height="${height}" fill="url(#posterDots)"/>
      <circle cx="48" cy="80" r="130" fill="${theme.soft2}"/><circle cx="1035" cy="160" r="165" fill="${theme.soft2}" opacity=".8"/><path d="M0 250 C190 195 310 290 500 235 S840 190 1080 260 L1080 0 L0 0Z" fill="${theme.soft}" opacity=".72"/>
      <g opacity=".72"><circle cx="73" cy="178" r="8" fill="${theme.accent}"/><circle cx="986" cy="58" r="8" fill="${theme.primary}"/><path d="M130 50 l8 17 18 3-13 13 3 19-16-9-17 9 4-19-14-13 19-3Z" fill="${theme.accent}"/><path d="M937 225 l7 14 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2Z" fill="${theme.primary}"/></g>
      <text x="540" y="82" class="title" font-size="57" fill="${theme.primary}" stroke="#fff" stroke-width="10" paint-order="stroke">${xml(receiptTitle)}</text>
      <text x="540" y="157" class="title" font-size="68" fill="${theme.dark}" stroke="#fff" stroke-width="11" paint-order="stroke">LỚP HỌC THẦY ĐỨC</text>
      <g><rect x="276" y="196" width="540" height="55" rx="27" fill="${theme.dark}" opacity=".14"/><rect x="270" y="190" width="540" height="55" rx="27" fill="url(#posterHead)"/><text x="540" y="226" class="title" font-size="25" fill="#fff">Học vui – Học tốt – Tiến bộ mỗi ngày!</text></g>
      <g><rect x="76" y="288" width="940" height="110" rx="24" fill="${theme.dark}" opacity=".12"/><rect x="70" y="280" width="940" height="110" rx="24" fill="#fff" stroke="${theme.primary}" stroke-width="3"/><line x1="570" y1="298" x2="570" y2="372" stroke="${theme.line}" stroke-width="2"/><line x1="710" y1="298" x2="710" y2="372" stroke="${theme.line}" stroke-width="2"/><circle cx="122" cy="335" r="34" fill="${theme.soft2}"/><text x="122" y="347" text-anchor="middle" font-size="37" fill="${theme.primary}">●</text><text x="360" y="317" class="label" font-size="17" text-anchor="middle">HỌC SINH</text><text x="360" y="357" class="value" font-size="${studentNameSize}" text-anchor="middle">${xml(studentName)}</text><text x="640" y="317" class="label" font-size="17" text-anchor="middle">LỚP</text><text x="640" y="357" class="value" text-anchor="middle">${xml(s.grade)}</text><text x="860" y="317" class="label" font-size="17" text-anchor="middle">MÔN HỌC</text><text x="860" y="357" class="value" font-size="25" text-anchor="middle">${xml(short(s.subjects,20))}</text></g>
      <rect x="50" y="425" width="980" height="${71+data.records.length*rowHeight}" rx="22" fill="#fff" stroke="${theme.primary}" stroke-width="3"/>
      <path d="M72 425 H1008 Q1030 425 1030 447 V496 H50 V447 Q50 425 72 425Z" fill="url(#posterHead)"/>
      <text x="95" y="469" class="head">STT</text><text x="215" y="469" class="head">NGÀY</text><text x="380" y="469" class="head">THỨ</text><text x="550" y="469" class="head">GIỜ HỌC</text><text x="780" y="469" class="head">MÔN HỌC</text><text x="980" y="469" class="head">CHECK</text>
      <g>${rowSvg}<line x1="140" y1="425" x2="140" y2="${rowsEnd}" stroke="${theme.line}"/><line x1="290" y1="425" x2="290" y2="${rowsEnd}" stroke="${theme.line}"/><line x1="470" y1="425" x2="470" y2="${rowsEnd}" stroke="${theme.line}"/><line x1="630" y1="425" x2="630" y2="${rowsEnd}" stroke="${theme.line}"/><line x1="930" y1="425" x2="930" y2="${rowsEnd}" stroke="${theme.line}"/></g>
      <g><rect x="80" y="${periodY}" width="920" height="60" rx="18" fill="${theme.soft}" stroke="${theme.line}"/><text x="105" y="${periodY+25}" class="label" font-size="15">GIAI ĐOẠN CHÍNH XÁC</text><text x="105" y="${periodY+49}" class="small" font-size="18">${xml(short(period,75))}${data.makeup?` • Có ${data.makeup} buổi học bù`:''}</text></g>
      <g><rect x="348" y="${feeTitleY}" width="384" height="48" rx="20" fill="url(#posterHead)"/><text x="540" y="${feeTitleY+30}" class="head" style="font-size:22px">${xml(feeHeading)}</text><rect x="80" y="${feeBoxY}" width="920" height="145" rx="24" fill="url(#posterFee)" stroke="${theme.primary}" stroke-width="3"/><rect x="108" y="${feeBoxY+22}" width="215" height="103" rx="18" fill="#fff" stroke="${theme.line}"/><text x="216" y="${feeBoxY+75}" class="money" font-size="49" fill="${theme.primary}">${data.records.length}</text><text x="216" y="${feeBoxY+108}" class="title" font-size="19" fill="${theme.dark}">BUỔI HỌC</text><text x="352" y="${feeBoxY+86}" class="money" font-size="52" fill="${theme.dark}">×</text><rect x="390" y="${feeBoxY+22}" width="248" height="103" rx="18" fill="#fff" stroke="${theme.line}"/><text x="514" y="${feeBoxY+70}" class="money" font-size="37" fill="${theme.success}">${xml(unitLabel)}</text><text x="514" y="${feeBoxY+106}" class="title" font-size="18" fill="${theme.dark}">/ BUỔI</text><text x="666" y="${feeBoxY+86}" class="money" font-size="48" fill="${theme.dark}">=</text><rect x="704" y="${feeBoxY+22}" width="268" height="103" rx="18" fill="${theme.soft}" stroke="${theme.line}"/><text x="838" y="${feeBoxY+70}" class="money" font-size="39" fill="${theme.dark}">${xml(totalLabel)}</text><text x="838" y="${feeBoxY+106}" class="title" font-size="18" fill="${theme.dark}">${xml(totalCaption)}</text></g>
      ${settlementBlock}
      <g><rect x="205" y="${footerY}" width="670" height="78" rx="38" fill="${theme.soft}" stroke="${theme.primary}" stroke-width="2" stroke-dasharray="8 5"/><text x="540" y="${footerY+34}" class="title" font-size="25" fill="${theme.dark}">Cảm ơn Quý phụ huynh đã tin tưởng</text><text x="540" y="${footerY+62}" class="title" font-size="22" fill="${theme.primary}">và đồng hành cùng Thầy Đức!</text><circle cx="168" cy="${footerY+38}" r="20" fill="${theme.accent}" opacity=".85"/><circle cx="912" cy="${footerY+38}" r="20" fill="${theme.primary}" opacity=".85"/></g>
    </svg>`
  }
  function renderPreview(){
    const preview=document.getElementById('tuitionPosterPreview'),summary=document.getElementById('tuitionNoticeSummary'),data=noticeData();
    if(!preview||!data)return;
    if(!data.records.length){preview.innerHTML='<div class="empty">Hãy chọn ít nhất một buổi để tạo phiếu.</div>';if(summary)summary.textContent='Chưa chọn buổi học.';return}
    preview.innerHTML=tuitionPosterSvg(data);
    if(summary)summary.innerHTML=`Đã chọn <b>${data.records.length} buổi</b>${data.future?` • <b>${data.future} buổi chưa học đã có TKB</b>`:''}${data.makeup?` • <b>${data.makeup} buổi học bù</b>`:''} • Tổng phiếu <b>${money(data.amount)}</b>. Giai đoạn từ <b>${esc(data.bounds.startTime)} • ${dateVN(data.bounds.startDate)}</b> đến <b>${esc(data.bounds.endTime)} • ${dateVN(data.bounds.endDate)}</b>.`
    if(summary&&!data.receipt){let qr=null;try{qr=receiptQrInfo(data)}catch{}summary.append(document.createElement('br'),document.createTextNode(qr?'VietQR: '+qr.note+' • Nội dung được chuẩn hóa tối đa 25 ký tự.':'Không có VietQR: chỉ tạo mã khi đúng tài khoản VPBank đã xác minh và số tiền hợp lệ. Có thể chuyển khoản thủ công theo thông tin trên phiếu.'))}
  }
  function syncStudent(form){
    state.studentId=form.elements.student.value;state.paymentId='';form.dataset.paymentId='';
    const ids=noticeDefaultIds(state.studentId),picker=document.getElementById('tuitionNoticeSessions');
    picker.innerHTML=noticeSessionPicker(state.studentId,'',ids);renderPreview()
  }
  function openNotice(studentId='',paymentId=''){
    const payment=noticePayment(paymentId),selected=payment?.student||studentId||db.students.find(item=>item.status==='active')?.id||db.students[0]?.id;
    if(!selected){toast('Chưa có học sinh để tạo phiếu học phí.');return}
    state.studentId=selected;state.paymentId=paymentId;
    const settings={...tuitionNoticeDefaults,...(db.tuitionNoticeSettings||{}),theme:'green'},selectedIds=noticeDefaultIds(selected,paymentId),students=db.students.filter(item=>item.status==='active'||item.id===selected);
    openModal(payment?'Tạo phiếu từ khoản học phí đã lưu':'Tạo phiếu thu học phí theo buổi',`<form id="tuitionNoticeForm" data-payment-id="${esc(paymentId)}" onsubmit="return false"><div class="tuition-poster-layout"><div class="tuition-poster-controls"><div class="forecast-note"><b>Chọn tự do các buổi đã học hoặc chưa học đã có trong Thời khóa biểu.</b> Phiếu này chỉ dùng để thông báo/thu học phí; chưa tự ghi “đã thu”, không đối trừ công nợ. Buổi chưa học được ghi “LỊCH” để tránh nhầm là đã hoàn thành.</div><div class="tuition-poster-fields"><div class="field full"><label>Học sinh</label><select name="student" onchange="syncTuitionNoticeStudent(this.form)" ${payment?'disabled':''}>${students.map(item=>`<option value="${item.id}" ${item.id===selected?'selected':''}>${esc(item.full||item.name)} • Lớp ${esc(item.grade)}</option>`).join('')}</select></div><div class="field"><label>Màu phiếu</label><input value="Xanh lá pastel • Cố định" readonly><input type="hidden" name="theme" value="green"></div><div class="field"><label>Ngân hàng</label><input name="bankName" maxlength="100" value="${esc(settings.bankName)}" oninput="renderTuitionNoticePreview()"></div><div class="field"><label>Số điện thoại / Zalo</label><input name="phone" maxlength="50" value="${esc(settings.phone)}" oninput="renderTuitionNoticePreview()"></div><div class="field"><label>Số tài khoản</label><input name="accountNumber" maxlength="100" value="${esc(settings.accountNumber)}" oninput="renderTuitionNoticePreview()"></div><div class="field full"><label>Nội dung chuyển khoản</label><input name="transferTemplate" maxlength="300" value="${esc(settings.transferTemplate)}" oninput="renderTuitionNoticePreview()"><small class="sub">Dùng {Học sinh} và {số buổi}; hệ thống tự thay đúng nội dung.</small></div></div><div class="field"><label>Chọn các buổi đưa lên phiếu (kể cả buổi chưa học)</label><div class="payment-session-picker" id="tuitionNoticeSessions">${noticeSessionPicker(selected,paymentId,selectedIds)}</div><div class="payment-selection-summary" id="tuitionNoticeSummary"></div></div><div class="tuition-poster-note">Thông tin ngân hàng được ghi nhớ và đồng bộ cùng dữ liệu lớp. Phiếu luôn dùng <b>Xanh lá pastel</b> và chỉ xuất ảnh trên thiết bị của thầy, không tự gửi cho ai.</div><div class="tuition-poster-actions"><button type="button" class="btn primary" onclick="shareTuitionNotice()">↗ Chia sẻ ảnh</button><button type="button" class="btn outline" onclick="downloadTuitionNotice()">⇩ Tải PNG</button><button type="button" class="btn outline" onclick="printTuitionNotice()">⎙ In / Lưu PDF</button></div></div><div class="tuition-poster-preview" id="tuitionPosterPreview"></div></div></form>`,true);
    if(payment){const form=document.getElementById('tuitionNoticeForm'),forecast=form?.querySelector('.forecast-note'),note=form?.querySelector('.tuition-poster-note'),fields=['bankName','phone','accountNumber','transferTemplate'];if(forecast)forecast.innerHTML='<b>Đây là phiếu thu xác nhận khoản tiền đã nhận.</b> Học sinh, số tiền và danh sách buổi được khóa theo khoản thu đã lưu; việc xuất phiếu không làm thay đổi công nợ.';fields.forEach(name=>form?.elements[name]?.closest('.field')?.setAttribute('hidden',''));const picker=form?.querySelector('#tuitionNoticeSessions')?.closest('.field');if(picker)picker.querySelector('label').textContent='Các buổi đã thu (chỉ xem)';if(note)note.textContent='Phiếu thu chỉ được tạo từ khoản đã ghi nhận. Ảnh được xuất trên thiết bị của thầy và không tự gửi cho ai.';const buttons=form?.querySelectorAll('.tuition-poster-actions button');if(buttons?.[0])buttons[0].textContent='↗ Chia sẻ phiếu thu';if(buttons?.[1])buttons[1].textContent='⇩ Tải phiếu thu';if(buttons?.[2])buttons[2].textContent='⎙ In phiếu thu'}
    renderPreview()
  }
  function currentSvg(){const svg=document.querySelector('#tuitionPosterPreview svg');if(!svg){alert('Hãy chọn ít nhất một buổi trước khi xuất phiếu.');return''}return svg.outerHTML}
  function pngBlobFromSvg(svg){
    return new Promise((resolve,reject)=>{const source=new Blob([svg],{type:'image/svg+xml;charset=utf-8'}),url=URL.createObjectURL(source),image=new Image();image.onload=()=>{try{const canvas=document.createElement('canvas');const w=Number(image.naturalWidth)||1080,h=Number(image.naturalHeight)||1800,scale=Math.min(2,8192/Math.max(w,h),Math.sqrt(16000000/(w*h)));canvas.width=Math.max(1,Math.floor(w*scale));canvas.height=Math.max(1,Math.floor(h*scale));const context=canvas.getContext('2d');context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);canvas.toBlob(blob=>{URL.revokeObjectURL(url);blob?resolve(blob):reject(new Error('Không tạo được ảnh PNG.'))},'image/png',1)}catch(error){URL.revokeObjectURL(url);reject(error)}};image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('Không đọc được bản xem trước.'))};image.src=url})
  }
  function noticeFilename(){const data=noticeData(),prefix=data?.receipt?'phieu-thu-hoc-phi':'phieu-hoc-phi';return`${prefix}-${fileSlug(data?.student?.full||data?.student?.name)}-${isoLocal(new Date())}.png`}
  function saveBlob(blob,name){const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  async function downloadNotice(){const svg=currentSvg();if(!svg)return;const form=document.getElementById('tuitionNoticeForm');rememberNoticeSettings(form);try{const data=noticeData(),blob=await pngBlobFromSvg(svg);saveBlob(blob,noticeFilename());toast(data?.receipt?'Đã tải phiếu thu dạng ảnh PNG.':'Đã tải phiếu học phí dạng ảnh PNG.')}catch(error){alert(`Chưa tải được ảnh: ${error.message}`)}}
  async function shareNotice(){const svg=currentSvg();if(!svg)return;const form=document.getElementById('tuitionNoticeForm');rememberNoticeSettings(form);try{const data=noticeData(),blob=await pngBlobFromSvg(svg),file=new File([blob],noticeFilename(),{type:'image/png'}),title=`${data?.receipt?'Phiếu thu học phí':'Phiếu học phí'} ${data.student.name}`,text=data?.receipt?'Xác nhận khoản học phí đã thu – Lớp học Thầy Đức':'Lịch học và học phí – Lớp học Thầy Đức';if(navigator.share&&navigator.canShare?.({files:[file]})){await navigator.share({title,text,files:[file]});toast('Đã mở bảng chia sẻ ảnh.')}else{saveBlob(blob,file.name);toast('Thiết bị chưa hỗ trợ chia sẻ trực tiếp; ảnh PNG đã được tải xuống.')}}catch(error){if(error?.name!=='AbortError')alert(`Chưa chia sẻ được ảnh: ${error.message}`)}}
  function printNotice(){const svg=currentSvg();if(!svg)return;const form=document.getElementById('tuitionNoticeForm');rememberNoticeSettings(form);const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'})),popup=window.open('','ducTuitionNoticePrint');if(!popup){URL.revokeObjectURL(url);alert('Trình duyệt đang chặn cửa sổ in. Hãy cho phép pop-up rồi thử lại.');return}popup.document.write(`<!doctype html><html><head><title>Phiếu học phí</title><style>@page{margin:0}body{margin:0;background:#fff;display:grid;place-items:center}img{display:block;width:min(100%,1080px);height:auto}@media print{img{width:100%}}</style></head><body><img src="${url}" onload="setTimeout(()=>window.print(),250)"></body></html>`);popup.document.close();setTimeout(()=>URL.revokeObjectURL(url),60000)}

  window.openTuitionNotice=openNotice;
  window.renderTuitionNoticePreview=renderPreview;
  window.syncTuitionNoticeStudent=syncStudent;
  window.downloadTuitionNotice=downloadNotice;
  window.shareTuitionNotice=shareNotice;
  window.printTuitionNotice=printNotice;
})();

(()=>{
  if(typeof window.renderStudents!=='function'||!document.getElementById('students'))return;

  let statusFilter='all';
  let sortMode='name-asc';
  let inactiveExpanded=localStorage.getItem('ducStudentInactiveExpanded')==='true';

  const style=document.createElement('style');
  style.id='student-list-enhancement-style';
  style.textContent=`
    .student-overview{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin:-2px 0 18px;padding:13px 15px;border:1px solid #cfe6e1;border-radius:16px;background:linear-gradient(90deg,#f0fdfa,#f8fbff)}
    .student-summary{display:flex;align-items:center;gap:9px;color:#475569;font-size:12px;font-weight:700}.student-summary:before{content:'●';color:var(--teal);font-size:10px}.student-summary b{color:var(--navy2)}
    .student-list-tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.student-filter-pills{display:inline-flex;gap:4px;padding:4px;border:1px solid var(--line);border-radius:13px;background:#fff}.student-filter-btn{border:0;background:transparent;color:#64748b;border-radius:9px;padding:7px 10px;font-size:11px;font-weight:850;white-space:nowrap}.student-filter-btn:hover{background:#f1f5f9;color:var(--ink)}.student-filter-btn.active{background:#e7f7f3;color:var(--teal);box-shadow:inset 0 0 0 1px #b9e4da}.student-filter-btn[data-student-filter="inactive"].active{background:#fff1f2;color:#be123c;box-shadow:inset 0 0 0 1px #fecdd3}.student-filter-count{display:inline-grid;place-items:center;min-width:20px;height:20px;margin-left:4px;padding:0 5px;border-radius:999px;background:#f1f5f9;color:#475569;font-size:10px}.student-filter-btn.active .student-filter-count{background:#fff;color:inherit}
    .student-sort-control{display:flex;align-items:center;gap:7px;color:#64748b;font-size:11px;font-weight:800}.student-sort-control select{min-width:150px;border:1px solid var(--line);border-radius:11px;padding:8px 10px;background:#fff;color:var(--ink);font-weight:700;outline:none}.student-sort-control select:focus{border-color:#58b9a8;box-shadow:0 0 0 3px #dff6f0}
    #studentGrid.student-groups{display:grid;grid-template-columns:1fr;gap:18px}.student-group{padding:16px;border:1px solid #dcebe7;border-radius:20px;background:rgba(255,255,255,.62)}.student-group.inactive-group{border-color:#e5e7eb;background:rgba(248,250,252,.78)}.student-group-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}.student-group.collapsed .student-group-head{margin-bottom:0}.student-group-title{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.student-group-title strong{color:var(--navy2);font-size:14px}.student-group-dot{width:9px;height:9px;border-radius:50%;background:var(--teal);box-shadow:0 0 0 4px #dff6f0}.inactive-group .student-group-dot{background:#ef4444;box-shadow:0 0 0 4px #fee2e2}.student-group-count{padding:3px 7px;border-radius:999px;background:#eaf7f4;color:var(--teal);font-size:10px;font-weight:850}.inactive-group .student-group-count{background:#fff1f2;color:#be123c}.student-group-caption{margin-top:3px;color:#94a3b8;font-size:10px}.student-group-toggle{border:1px solid var(--line);background:#fff;color:#64748b;border-radius:10px;padding:7px 10px;font-size:10px;font-weight:850;white-space:nowrap}.student-group-toggle:hover{border-color:#cbd5e1;background:#f8fafc;color:var(--ink)}.student-group.collapsed>.student-grid{display:none}.student-group>.student-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
    .student-card.inactive{border-color:#e5e7eb;background:linear-gradient(145deg,#fff,#fbfcfd);box-shadow:0 10px 28px rgba(15,45,70,.055)}.student-card.inactive:hover{border-color:#d1d5db;box-shadow:0 13px 30px rgba(15,45,70,.075)}.student-card.inactive .student-meta{background:#fafafa}.student-card.inactive .student-footer>b{color:#64748b}.student-card.inactive:before{width:3px;background:#ef4444}
    @media(max-width:1180px){.student-group>.student-grid{grid-template-columns:repeat(2,1fr)}}
    @media(max-width:860px){.student-overview{align-items:stretch}.student-list-tools{width:100%;justify-content:space-between}.student-group>.student-grid{grid-template-columns:1fr}}
    @media(max-width:560px){.student-list-tools,.student-filter-pills,.student-sort-control,.student-sort-control select{width:100%}.student-filter-pills{display:grid;grid-template-columns:repeat(3,1fr)}.student-filter-btn{padding:8px 5px}.student-sort-control{justify-content:space-between}.student-sort-control select{flex:1;min-width:0}.student-group{padding:12px}.student-group-head{align-items:flex-start}.student-group-toggle{padding:6px 8px}.student-card .student-footer{align-items:flex-start;flex-direction:column}.student-card .student-footer .actions{width:100%}}
  `;
  document.head.appendChild(style);

  const page=document.getElementById('students');
  const pageHead=page.querySelector('.page-head');
  const host=document.getElementById('studentGrid');
  if(!pageHead||!host)return;
  host.classList.remove('student-grid');
  host.classList.add('student-groups');

  const overview=document.createElement('div');
  overview.className='student-overview';
  overview.innerHTML=`<div class="student-summary" id="studentSummaryText"></div><div class="student-list-tools"><div class="student-filter-pills" role="group" aria-label="Lọc học sinh theo trạng thái"><button type="button" class="student-filter-btn active" data-student-filter="all">Tất cả <span class="student-filter-count" data-student-count="all">0</span></button><button type="button" class="student-filter-btn" data-student-filter="active">Đang học <span class="student-filter-count" data-student-count="active">0</span></button><button type="button" class="student-filter-btn" data-student-filter="inactive">Đã nghỉ <span class="student-filter-count" data-student-count="inactive">0</span></button></div><label class="student-sort-control">Sắp xếp<select id="studentSortEnhanced"><option value="name-asc">Tên A → Z</option><option value="name-desc">Tên Z → A</option><option value="grade-asc">Lớp thấp → cao</option><option value="grade-desc">Lớp cao → thấp</option></select></label></div>`;
  pageHead.insertAdjacentElement('afterend',overview);

  overview.addEventListener('click',event=>{
    const button=event.target.closest('[data-student-filter]');
    if(!button)return;
    statusFilter=button.dataset.studentFilter||'all';
    if(statusFilter==='inactive')inactiveExpanded=true;
    renderStudentsEnhanced();
  });
  overview.querySelector('#studentSortEnhanced').addEventListener('change',event=>{sortMode=event.target.value||'name-asc';renderStudentsEnhanced()});
  host.addEventListener('click',event=>{
    const button=event.target.closest('[data-student-toggle-inactive]');
    if(!button)return;
    event.stopPropagation();
    inactiveExpanded=!inactiveExpanded;
    localStorage.setItem('ducStudentInactiveExpanded',String(inactiveExpanded));
    renderStudentsEnhanced();
  });

  const normalizeSearch=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLocaleLowerCase('vi').trim();
  const displayName=item=>studentExtendedProfile(item.id).fullName||item.full||item.name||'';
  const shortName=item=>item.name||displayName(item);
  const gradeNumber=item=>{const profile=studentExtendedProfile(item.id),match=String(profile.gradeText||item.grade||'').match(/\d+/);return match?Number(match[0]):999};
  const compareName=(left,right)=>String(shortName(left)).localeCompare(String(shortName(right)),'vi',{sensitivity:'base'})||String(displayName(left)).localeCompare(String(displayName(right)),'vi',{sensitivity:'base'});
  const compareStudents=(left,right)=>{
    if(sortMode==='name-desc')return-compareName(left,right);
    if(sortMode==='grade-asc')return gradeNumber(left)-gradeNumber(right)||compareName(left,right);
    if(sortMode==='grade-desc')return gradeNumber(right)-gradeNumber(left)||compareName(left,right);
    return compareName(left,right);
  };

  function studentCardHtml(item,feeMap){
    const profile=studentExtendedProfile(item.id),active=item.status!=='inactive',initials=String(item.name||profile.fullName).split(' ').filter(Boolean).map(part=>part[0]).slice(-2).join(''),avatar=profile.avatarUrl?`<div class="student-avatar has-photo"><img src="${esc(profile.avatarUrl)}" alt="Ảnh ${esc(item.name)}"></div>`:`<div class="student-avatar">${esc(initials)}</div>`,sessions=feeMap.get(item.id)?.sessions||0;
    return `<article class="student-card ${active?'':'inactive'}" role="button" tabindex="0" onclick="openStudentDetail('${item.id}')" onkeydown="if(event.key==='Enter')openStudentDetail('${item.id}')"><div class="student-top">${avatar}<div><h3>${esc(profile.fullName)}</h3><span class="badge ${active?'green':'red'}"><i class="dot"></i>${active?'Đang học':'Đã nghỉ'}</span></div></div><div class="student-meta"><div><small>Lớp</small><b>${esc(profile.gradeText||item.grade)}</b></div><div><small>Trường</small><b>${esc(profile.school||'Chưa điền')}</b></div><div><small>Môn học</small><b>${esc(item.subjects)}</b></div><div><small>Đơn giá</small><b>${money(item.fee)}/buổi</b></div></div><div class="student-footer"><b>${sessions} buổi tính phí</b><div class="actions"><button class="btn soft small" onclick="event.stopPropagation();openStudentDetail('${item.id}')">Hồ sơ & lịch học</button><button class="btn outline small" onclick="event.stopPropagation();editStudent('${item.id}')">Sửa</button><button class="btn danger small" onclick="event.stopPropagation();deleteStudent('${item.id}')">Xóa</button></div></div></article>`;
  }

  function groupHtml(kind,items,feeMap,forceExpanded=false){
    if(!items.length)return'';
    const inactive=kind==='inactive',collapsed=inactive&&!forceExpanded&&!inactiveExpanded,label=inactive?'Đã nghỉ':'Đang học',caption=inactive?'Hồ sơ học sinh cũ được tách riêng để danh sách chính gọn hơn.':'Học sinh hiện đang theo học và cần ưu tiên quản lý hằng ngày.',toggle=inactive?`<button type="button" class="student-group-toggle" data-student-toggle-inactive aria-expanded="${collapsed?'false':'true'}">${collapsed?'Hiện danh sách ↓':'Thu gọn ↑'}</button>`:'';
    return `<section class="student-group ${inactive?'inactive-group':''} ${collapsed?'collapsed':''}"><div class="student-group-head"><div><div class="student-group-title"><span class="student-group-dot"></span><strong>${label}</strong><span class="student-group-count">${items.length} học sinh</span></div><div class="student-group-caption">${caption}</div></div>${toggle}</div><div class="student-grid">${items.map(item=>studentCardHtml(item,feeMap)).join('')}</div></section>`;
  }

  function renderStudentsEnhanced(){
    const query=normalizeSearch(document.getElementById('studentSearch')?.value),all=[...(db.students||[])],activeTotal=all.filter(item=>item.status!=='inactive').length,inactiveTotal=all.length-activeTotal,feeMap=new Map(feeRows().map(row=>[row.id,row]));
    overview.querySelectorAll('[data-student-count]').forEach(node=>{const key=node.dataset.studentCount;node.textContent=key==='active'?activeTotal:key==='inactive'?inactiveTotal:all.length});
    overview.querySelectorAll('[data-student-filter]').forEach(button=>{const selected=button.dataset.studentFilter===statusFilter;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected))});
    const matching=all.filter(item=>{const profile=studentExtendedProfile(item.id),haystack=normalizeSearch([item.full,item.name,item.subjects,profile.fullName,profile.school,profile.gradeText].join(' '));return!query||haystack.includes(query)}),visible=matching.filter(item=>statusFilter==='all'||(statusFilter==='active'?item.status!=='inactive':item.status==='inactive')),active=visible.filter(item=>item.status!=='inactive').sort(compareStudents),inactive=visible.filter(item=>item.status==='inactive').sort(compareStudents),summary=document.getElementById('studentSummaryText');
    if(summary){const narrowed=query||statusFilter!=='all';summary.innerHTML=narrowed?`Đang hiển thị <b>${visible.length}/${all.length}</b> học sinh • ${active.length} đang học • ${inactive.length} đã nghỉ`:`<b>${activeTotal}</b> đang học • <b>${inactiveTotal}</b> đã nghỉ • <b>${all.length}</b> tổng cộng`}
    if(!visible.length){host.innerHTML='<div class="empty">Không tìm thấy học sinh phù hợp.</div>';fillStudentSelects();return}
    if(statusFilter==='active')host.innerHTML=groupHtml('active',active,feeMap,true);
    else if(statusFilter==='inactive')host.innerHTML=groupHtml('inactive',inactive,feeMap,true);
    else host.innerHTML=groupHtml('active',active,feeMap,true)+groupHtml('inactive',inactive,feeMap,Boolean(query));
    fillStudentSelects();
  }

  window.renderStudents=renderStudentsEnhanced;
  renderStudentsEnhanced();
})();