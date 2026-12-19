import { Body, Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { RequirePermission } from "../../common/access.guard.js";
import { createTeamInput, teamMemberInput, updateTeamInput } from "./team-rules.js";
import { TeamsService } from "./teams.service.js";

type UserRequest = Request & { userId: string };

@Controller("teams")
export class TeamsController {
  constructor(@Inject(TeamsService) private readonly teams: TeamsService) {}

  @Get()
  @RequirePermission("employees", "view")
  list(@Req() request: UserRequest) {
    return this.teams.list(request.userId);
  }

  @Post()
  @RequirePermission("employees", "create")
  create(@Body() body: unknown, @Req() request: UserRequest) {
    return this.teams.create(createTeamInput.parse(body), request.userId);
  }

  @Patch(":id")
  @RequirePermission("employees", "edit")
  update(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() request: UserRequest) {
    return this.teams.update(id, updateTeamInput.parse(body), request.userId);
  }

  @Post(":id/members")
  @RequirePermission("employees", "edit")
  addMember(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() request: UserRequest) {
    return this.teams.addMember(id, teamMemberInput.parse(body).userId, request.userId);
  }

  @Delete(":id/members/:userId")
  @RequirePermission("employees", "edit")
  removeMember(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Req() request: UserRequest,
  ) {
    return this.teams.removeMember(id, userId, request.userId);
  }
}
