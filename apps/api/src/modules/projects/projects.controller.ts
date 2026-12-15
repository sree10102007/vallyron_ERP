import { Body, Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Query, Req } from "@nestjs/common";
import {
  createProjectSchema,
  createTaskSchema,
  projectListQuerySchema,
  taskListQuerySchema,
  updateProjectSchema,
  updateTaskSchema,
} from "@vallyron/shared";
import type { Request } from "express";
import { RequirePermission } from "../../common/access.guard.js";
import { ProjectsService } from "./projects.service.js";

type UserRequest = Request & { userId: string };

@Controller("projects")
export class ProjectsController {
  constructor(@Inject(ProjectsService) private readonly projects: ProjectsService) {}

  @Get()
  @RequirePermission("projects", "view")
  list(@Query() query: Record<string, unknown>) {
    const q = projectListQuerySchema.parse(query);
    return this.projects.list(q.page, q.pageSize, q.search, q.status, q.clientId);
  }

  @Post()
  @RequirePermission("projects", "create")
  create(@Body() body: unknown, @Req() req: UserRequest) {
    return this.projects.create(createProjectSchema.parse(body), req.userId);
  }

  @Get(":id")
  @RequirePermission("projects", "view")
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.projects.get(id);
  }

  @Patch(":id")
  @RequirePermission("projects", "edit")
  update(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: UserRequest) {
    return this.projects.update(id, updateProjectSchema.parse(body), req.userId);
  }

  @Delete(":id")
  @RequirePermission("projects", "delete")
  archive(@Param("id", ParseUUIDPipe) id: string, @Req() req: UserRequest) {
    return this.projects.archiveProject(id, req.userId);
  }
}

@Controller("tasks")
export class TasksController {
  constructor(@Inject(ProjectsService) private readonly projects: ProjectsService) {}

  @Get()
  @RequirePermission("projects", "view")
  list(@Query() query: Record<string, unknown>) {
    const q = taskListQuerySchema.parse(query);
    return this.projects.listTasks(q.page, q.pageSize, q.search, q.status, q.projectId, q.assigneeId);
  }

  @Post()
  @RequirePermission("projects", "create")
  create(@Body() body: unknown, @Req() req: UserRequest) {
    return this.projects.createTask(createTaskSchema.parse(body), req.userId);
  }

  @Patch(":id")
  @RequirePermission("projects", "edit")
  update(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: UserRequest) {
    return this.projects.updateTask(id, updateTaskSchema.parse(body), req.userId);
  }

  @Delete(":id")
  @RequirePermission("projects", "delete")
  archive(@Param("id", ParseUUIDPipe) id: string, @Req() req: UserRequest) {
    return this.projects.archiveTask(id, req.userId);
  }
}
