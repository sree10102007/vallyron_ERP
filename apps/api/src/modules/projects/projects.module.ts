import { Module } from "@nestjs/common";
import { ProjectsController, TasksController } from "./projects.controller.js";
import { ProjectsService } from "./projects.service.js";

@Module({ controllers: [ProjectsController, TasksController], providers: [ProjectsService] })
export class ProjectsModule {}
