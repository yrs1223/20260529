<script setup>
import { ref, onMounted, computed } from 'vue';
import ICAL from 'ical.js';

const events = ref([]);
const categories = ref([]);
const isModalOpen = ref(false);
const isCatModalOpen = ref(false);
const newCatName = ref('');

// 目前日曆顯示的年月
const viewDate = ref(new Date(2026, 4, 1)); // 預設 2026 年 5 月
const monthYearLabel = computed(() => {
  return viewDate.value.toLocaleDateString('zh-TW', { year: 'numeric', month: 'long' });
});

const form = ref({
  id: null,
  title: '',
  start: '',
  end: '',
  category: '',
  description: ''
});

// 初始化資料
const fetchData = () => {
  google.script.run.withSuccessHandler(res => {
    events.value = res.map(e => ({ ...e, start: new Date(e.start), end: new Date(e.end) }));
  }).withFailureHandler(err => console.error(err)).getEvents();

  google.script.run.withSuccessHandler(res => {
    categories.value = res;
  }).getCategories();
};

onMounted(fetchData);

// 計算當月日曆格子
const calendarDays = computed(() => {
  const year = viewDate.value.getFullYear();
  const month = viewDate.value.getMonth();
  
  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const lastDateOfMonth = new Date(year, month + 1, 0).getDate();
  
  const days = [];
  // 填充月初空白格子
  for (let i = 0; i < firstDayOfMonth; i++) {
    days.push({ day: null, events: [] });
  }
  // 填充日期格子
  for (let i = 1; i <= lastDateOfMonth; i++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
    const dayEvents = [...events.value]
      .filter(e => e.start.toLocaleDateString('en-CA') === dateStr)
      .sort((a, b) => a.start - b.start);
    days.push({ day: i, dateStr, events: dayEvents });
  }
  return days;
});

// 事件處理
const openAddModal = () => {
  form.value = { id: null, title: '', start: '', end: '', category: categories.value[0], description: '' };
  isModalOpen.value = true;
};

const editEvent = (event) => {
  form.value = { 
    ...event, 
    start: new Date(event.start.getTime() - event.start.getTimezoneOffset() * 60000).toISOString().slice(0, 16),
    end: new Date(event.end.getTime() - event.end.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  };
  isModalOpen.value = true;
};

const submitForm = () => {
  const payload = { ...form.value };
  const method = payload.id ? 'updateEvent' : 'saveEvent';
  
  google.script.run.withSuccessHandler(() => {
    isModalOpen.value = false;
    fetchData();
  })[method](payload);
};

const removeEvent = (id) => {
  if (confirm('確定刪除？')) {
    google.script.run.withSuccessHandler(fetchData).deleteEvent(id);
  }
};

// 切換月份
const changeMonth = (delta) => {
  const newDate = new Date(viewDate.value);
  newDate.setMonth(newDate.getMonth() + delta);
  viewDate.value = newDate;
};

// 分類處理
const addCategory = () => {
  if (!newCatName.value) return;
  google.script.run.withSuccessHandler(res => {
    categories.value.push(res);
    newCatName.value = '';
    isCatModalOpen.value = false;
  }).saveCategory(newCatName.value);
};

// ICS 匯入匯出
const exportICS = () => {
  const cal = new ICAL.Component('vcalendar');
  events.value.forEach(e => {
    const vevent = new ICAL.Component('vevent');
    const event = new ICAL.Event(vevent);
    event.summary = e.title;
    event.startDate = ICAL.Time.fromJSDate(e.start);
    event.endDate = ICAL.Time.fromJSDate(e.end);
    event.description = e.description;
    cal.addSubcomponent(vevent);
  });
  const blob = new Blob([cal.toString()], { type: 'text/calendar' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'calendar.ics';
  link.click();
};

const importICS = (evt) => {
  const file = evt.target.files[0];
  const reader = new FileReader();
  reader.onload = (e) => {
    const jcal = ICAL.parse(e.target.result);
    const comp = new ICAL.Component(jcal);
    const vevents = comp.getAllSubcomponents('vevent');
    vevents.forEach(ve => {
      const event = new ICAL.Event(ve);
      google.script.run.withSuccessHandler(fetchData).saveEvent({
        title: event.summary,
        start: event.startDate.toJSDate().toISOString(),
        end: event.endDate.toJSDate().toISOString(),
        description: event.description || '',
        category: 'Imported',
        icsUid: event.uid
      });
    });
  };
  reader.readAsText(file);
};
</script>

<template>
  <div class="calendar-container">
    <div class="hero">
      <h1>{{ monthYearLabel }}</h1>
      <div class="controls">
        <button class="btn" @click="changeMonth(-1)">◀ 上個月</button>
        <button class="counter" @click="openAddModal">＋ 新增事項</button>
        <button class="counter" @click="isCatModalOpen = true">📁 管理分類</button>
        <button class="btn" @click="changeMonth(1)">下個月 ▶</button>
      </div>
      <div class="controls secondary">
        <button class="btn-outline" @click="exportICS">📤 匯出所有 ICS</button>
        <label class="counter" style="cursor:pointer">
          📥 匯入 ICS 檔案
          <input type="file" @change="importICS" hidden accept=".ics">
        </label>
      </div>
    </div>

    <div class="calendar-grid">
      <div class="weekday">日</div>
      <div class="weekday">一</div>
      <div class="weekday">二</div>
      <div class="weekday">三</div>
      <div class="weekday">四</div>
      <div class="weekday">五</div>
      <div class="weekday">六</div>
      
      <div v-for="(d, idx) in calendarDays" :key="idx" class="day-cell" :class="{ empty: !d.day }">
        <div class="day-num">{{ d.day }}</div>
        <div class="day-events">
          <div v-for="e in d.events" :key="e.id" class="mini-event" @click="editEvent(e)">
            {{ e.title }}
          </div>
        </div>
      </div>
    </div>

    <!-- 事件彈窗 -->
    <div v-if="isModalOpen" class="modal">
      <div class="modal-body">
        <h2>{{ form.id ? '編輯事項' : '新增事項' }}</h2>
        <input v-model="form.title" placeholder="標題">
        <div class="row">
          <input type="datetime-local" v-model="form.start">
          <input type="datetime-local" v-model="form.end">
        </div>
        <select v-model="form.category">
          <option v-for="c in categories" :key="c" :value="c">{{ c }}</option>
        </select>
        <textarea v-model="form.description" placeholder="描述"></textarea>
        <div class="modal-footer">
          <button @click="submitForm">儲存</button>
          <button @click="isModalOpen = false">取消</button>
        </div>
      </div>
    </div>

    <!-- 分類彈窗 -->
    <div v-if="isCatModalOpen" class="modal">
      <div class="modal-body">
        <h2>新增分類</h2>
        <input v-model="newCatName" placeholder="分類名稱">
        <div class="modal-footer">
          <button @click="addCategory">新增</button>
          <button @click="isCatModalOpen = false">關閉</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.calendar-container {
  max-width: 1000px;
  margin: 0 auto;
  padding: 20px;
  background: #fafafa;
  min-height: 100vh;
}

.controls {
  display: flex;
  gap: 10px;
  justify-content: center;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.secondary {
  margin-top: 5px;
  font-size: 0.9em;
}

.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  border: 1px solid #ddd;
  background: #fff;
  box-shadow: 0 4px 6px rgba(0,0,0,0.05);
}

.weekday {
  background: #eee;
  padding: 10px;
  text-align: center;
  font-weight: bold;
  border-bottom: 1px solid #ddd;
}

.day-cell {
  min-height: 120px;
  border-right: 1px solid #eee;
  border-bottom: 1px solid #eee;
  padding: 5px;
  position: relative;
}

.day-cell.empty {
  background: #fdfdfd;
}

.day-num {
  font-size: 0.85em;
  color: #888;
  margin-bottom: 5px;
}

.mini-event {
  font-size: 0.75em;
  background: #2196f3;
  color: white;
  padding: 2px 4px;
  border-radius: 3px;
  margin-bottom: 3px;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mini-event:hover {
  background: #1976d2;
}

.btn, .counter {
  padding: 8px 16px;
  border-radius: 4px;
  border: 1px solid #ddd;
  background: white;
  cursor: pointer;
  transition: background 0.2s;
}

.btn:hover { background: #f0f0f0; }

.btn-outline {
  background: transparent;
  border: 1px solid #2196f3;
  color: #2196f3;
  padding: 5px 12px;
  border-radius: 4px;
  cursor: pointer;
}

.modal {
  position: fixed;
  top: 0; left: 0; width: 100%; height: 100%;
  background: rgba(0,0,0,0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}

.modal-body {
  background: #fff;
  padding: 30px;
  border-radius: 12px;
  width: 400px;
  display: flex;
  flex-direction: column;
  gap: 15px;
  box-shadow: 0 20px 40px rgba(0,0,0,0.3);
}

.modal-body input, .modal-body select, .modal-body textarea {
  padding: 8px;
  border: 1px solid #ddd;
  border-radius: 4px;
}

.row {
  display: flex;
  gap: 10px;
}

.row input {
  flex: 1;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.modal-footer button {
  padding: 8px 20px;
  border-radius: 6px;
  border: 1px solid #ccc;
  cursor: pointer;
}

.modal-footer button:first-child {
  background: #2196f3;
  color: white;
  border-color: #2196f3;
}
</style>
