<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import TaskForm from './components/TaskForm.vue';
import TaskItem from './components/TaskItem.vue';
import { taskApi } from './services/api';
import type { CreateTaskInput, Task, UpdateTaskInput } from './types/task';

type Filter = 'all' | 'active' | 'completed';

const tasks = ref<Task[]>([]);
const loading = ref(true);
const saving = ref(false);
const error = ref('');
const filter = ref<Filter>('all');

const filteredTasks = computed(() => {
  if (filter.value === 'active') return tasks.value.filter((task) => !task.completed);
  if (filter.value === 'completed') return tasks.value.filter((task) => task.completed);
  return tasks.value;
});

const completedCount = computed(() => tasks.value.filter((task) => task.completed).length);

async function loadTasks(): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    tasks.value = await taskApi.list();
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'Không thể tải dữ liệu.';
  } finally {
    loading.value = false;
  }
}

async function createTask(payload: CreateTaskInput): Promise<void> {
  saving.value = true;
  error.value = '';
  try {
    const created = await taskApi.create(payload);
    tasks.value.unshift(created);
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'Không thể tạo công việc.';
  } finally {
    saving.value = false;
  }
}

async function updateTask(id: string, payload: UpdateTaskInput): Promise<void> {
  error.value = '';
  try {
    const updated = await taskApi.update(id, payload);
    tasks.value = tasks.value.map((task) => (task.id === id ? updated : task));
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'Không thể cập nhật công việc.';
  }
}

async function removeTask(id: string): Promise<void> {
  error.value = '';
  try {
    await taskApi.remove(id);
    tasks.value = tasks.value.filter((task) => task.id !== id);
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : 'Không thể xóa công việc.';
  }
}

onMounted(loadTasks);
</script>

<template>
  <div class="app-shell">
    <header class="hero">
      <p class="eyebrow">FULL-STACK TRAINING EXAMPLE</p>
      <h1>Task Manager</h1>
      <p>Ví dụ Vue 3 + NestJS + PostgreSQL dành cho học Vibe Coding với Codex.</p>
      <div class="stats">
        <span>{{ tasks.length }} công việc</span>
        <span>{{ completedCount }} đã hoàn thành</span>
      </div>
    </header>

    <main>
      <TaskForm @submit="createTask" />
      <p v-if="saving" class="status">Đang lưu dữ liệu...</p>

      <section class="task-section">
        <div class="section-header">
          <h2>Danh sách công việc</h2>
          <div class="filters" role="group" aria-label="Lọc công việc">
            <button :class="{ active: filter === 'all' }" @click="filter = 'all'">Tất cả</button>
            <button :class="{ active: filter === 'active' }" @click="filter = 'active'">Đang làm</button>
            <button :class="{ active: filter === 'completed' }" @click="filter = 'completed'">Đã xong</button>
          </div>
        </div>

        <div v-if="error" class="error-state">
          <p>{{ error }}</p>
          <button @click="loadTasks">Thử lại</button>
        </div>
        <p v-else-if="loading" class="status">Đang tải dữ liệu...</p>
        <p v-else-if="filteredTasks.length === 0" class="empty-state">Chưa có công việc phù hợp.</p>
        <div v-else class="task-list">
          <TaskItem
            v-for="task in filteredTasks"
            :key="task.id"
            :task="task"
            @update="updateTask"
            @remove="removeTask"
          />
        </div>
      </section>
    </main>
  </div>
</template>
