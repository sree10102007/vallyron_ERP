import {
  Body,
  BadRequestException,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  createClientContactSchema,
  createClientNoteSchema,
  createClientSchema,
  paginationSchema,
} from "@vallyron/shared";
import type { Request } from "express";
import { RequirePermission } from "../../common/access.guard.js";
import { ClientsService } from "./clients.service.js";

type UserRequest = Request & { userId: string };
@Controller("clients")
export class ClientsController {
  constructor(@Inject(ClientsService) private readonly clients: ClientsService) {}
  @Get()
  @RequirePermission("clients", "view")
  list(@Query() query: Record<string, unknown>) {
    const q = paginationSchema.parse(query);
    return this.clients.list(q.page, q.pageSize, q.search);
  }
  @Get(":id")
  @RequirePermission("clients", "view")
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.clients.get(id);
  }
  @Post(":id/contacts")
  @RequirePermission("clients", "edit")
  addContact(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: UserRequest) {
    return this.clients.addContact(id, createClientContactSchema.parse(body), req.userId);
  }
  @Delete(":id/contacts/:contactId")
  @RequirePermission("clients", "edit")
  removeContact(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("contactId", ParseUUIDPipe) contactId: string,
    @Req() req: UserRequest,
  ) {
    return this.clients.removeContact(id, contactId, req.userId);
  }
  @Post(":id/notes")
  @RequirePermission("clients", "edit")
  addNote(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: UserRequest) {
    return this.clients.addNote(id, createClientNoteSchema.parse(body), req.userId);
  }
  @Post(":id/files")
  @RequirePermission("clients", "edit")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: 10 * 1024 * 1024 },
      fileFilter: (_request, file, callback) => {
        if (!["application/pdf", "image/jpeg", "image/png"].includes(file.mimetype))
          return callback(
            new BadRequestException({
              error: { code: "UNSUPPORTED_FILE", message: "Upload a PDF, JPEG or PNG file" },
            }),
            false,
          );
        callback(null, true);
      },
    }),
  )
  uploadFile(
    @Param("id", ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() req: UserRequest,
  ) {
    if (!file)
      throw new BadRequestException({
        error: { code: "MISSING_FILE", message: "Choose a PDF, JPEG or PNG file up to 10 MB" },
      });
    return this.clients.uploadFile(id, file, req.userId);
  }
  @Post()
  @RequirePermission("clients", "create")
  create(@Body() body: unknown, @Req() req: UserRequest) {
    return this.clients.create(createClientSchema.parse(body), req.userId);
  }
  @Patch(":id")
  @RequirePermission("clients", "edit")
  update(@Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: UserRequest) {
    return this.clients.update(id, createClientSchema.partial().parse(body), req.userId);
  }
  @Delete(":id")
  @RequirePermission("clients", "delete")
  remove(@Param("id", ParseUUIDPipe) id: string, @Req() req: UserRequest) {
    return this.clients.remove(id, req.userId);
  }
}
