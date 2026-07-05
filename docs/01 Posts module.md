Here's a simple, clean CRUD implementation for a `posts` module in NestJS, including DTOs, entity, service, and controller.
## DTOs and entities
## Project structure

```
src/
  posts/
    dto/
      create-post.dto.ts
      update-post.dto.ts
      post.dto.ts
    entities/
      post.entity.ts
    posts.controller.ts
    posts.service.ts
    posts.module.ts
```

## 1. Entity

```typescript
// src/posts/entities/post.entity.ts
export class Post {
  id: string;
  title: string;
  content: string;
  createdAt: Date;
  updatedAt: Date;
}
```

## 2. DTOs

**Create DTO** — only the fields a client is allowed to send when creating a post.

```typescript
// src/posts/dto/create-post.dto.ts
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreatePostDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @IsString()
  @IsNotEmpty()
  content: string;
}
```

**Update DTO** — reuses `CreatePostDto` but makes all fields optional (standard NestJS pattern via `PartialType`).

```typescript
// src/posts/dto/update-post.dto.ts
import { PartialType } from '@nestjs/mapped-types';
import { CreatePostDto } from './create-post.dto';

export class UpdatePostDto extends PartialType(CreatePostDto) {}
```

**Response DTO** — shapes what actually goes back to the client (this is the “output” DTO, often overlooked but just as important as input DTOs).

```typescript
// src/posts/dto/post.dto.ts
import { Exclude, Expose } from 'class-transformer';

@Exclude()
export class PostDto {
  @Expose()
  id: string;

  @Expose()
  title: string;

  @Expose()
  content: string;

  @Expose()
  createdAt: Date;

  @Expose()
  updatedAt: Date;

  constructor(partial: Partial<PostDto>) {
    Object.assign(this, partial);
  }
}
```

> `@Exclude()` / `@Expose()` from `class-transformer` let you control exactly what gets serialized — handy if you later add fields like `authorEmail` that shouldn't leave the service layer.

## 3. Service

In-memory store here for simplicity — swap the internals for TypeORM/Prisma later without touching the controller.

```typescript
// src/posts/posts.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { Post } from './entities/post.entity';

@Injectable()
export class PostsService {
  private posts: Post[] = [];

  create(dto: CreatePostDto): Post {
    const now = new Date();
    const post: Post = {
      id: randomUUID(),
      title: dto.title,
      content: dto.content,
      createdAt: now,
      updatedAt: now,
    };
    this.posts.push(post);
    return post;
  }

  findAll(): Post[] {
    return this.posts;
  }

  findOne(id: string): Post {
    const post = this.posts.find((p) => p.id === id);
    if (!post) {
      throw new NotFoundException(`Post with id ${id} not found`);
    }
    return post;
  }

  update(id: string, dto: UpdatePostDto): Post {
    const post = this.findOne(id);
    Object.assign(post, dto, { updatedAt: new Date() });
    return post;
  }

  remove(id: string): void {
    const index = this.posts.findIndex((p) => p.id === id);
    if (index === -1) {
      throw new NotFoundException(`Post with id ${id} not found`);
    }
    this.posts.splice(index, 1);
  }
}
```

## 4. Controller

```typescript
// src/posts/posts.controller.ts
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post as HttpPost,
} from '@nestjs/common';
import { PostsService } from './posts.service';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { PostDto } from './dto/post.dto';

@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @HttpPost()
  create(@Body() createPostDto: CreatePostDto): PostDto {
    const post = this.postsService.create(createPostDto);
    return new PostDto(post);
  }

  @Get()
  findAll(): PostDto[] {
    return this.postsService.findAll().map((post) => new PostDto(post));
  }

  @Get(':id')
  findOne(@Param('id') id: string): PostDto {
    const post = this.postsService.findOne(id);
    return new PostDto(post);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updatePostDto: UpdatePostDto,
  ): PostDto {
    const post = this.postsService.update(id, updatePostDto);
    return new PostDto(post);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string): void {
    this.postsService.remove(id);
  }
}
```

## 5. Module

```typescript
// src/posts/posts.module.ts
import { Module } from '@nestjs/common';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';

@Module({
  controllers: [PostsController],
  providers: [PostsService],
})
export class PostsModule {}
```

Register it in `AppModule`:

```typescript
// src/app.module.ts
import { Module } from '@nestjs/common';
import { PostsModule } from './posts/posts.module';

@Module({
  imports: [PostsModule],
})
export class AppModule {}
```

## Enabling validation globally

For `class-validator` decorators on `CreatePostDto`/`UpdatePostDto` to actually run, enable the `ValidationPipe` in `main.ts`:

```typescript
// src/main.ts
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strips properties not in the DTO
      forbidNonWhitelisted: true, // throws if extra properties are sent
      transform: true, // auto-transforms payloads to DTO instances
    }),
  );
  await app.listen(3000);
}
bootstrap();
```

Don't forget the packages:

```bash
npm install class-validator class-transformer @nestjs/mapped-types
```

### Why this shape works well

- **`CreatePostDto`** validates and restricts input on creation — no `id`/`createdAt` fields a client could tamper with.
- **`UpdatePostDto`** reuses the create DTO via `PartialType`, avoiding duplication while making every field optional for `PATCH`.
- **`PostDto`** decouples your internal entity from your API response shape — useful once the entity picks up fields (password hashes, internal flags, ORM metadata) you don't want serialized.

If you want, I can extend this same structure to use TypeORM with a real database, or add Swagger decorators (`@ApiProperty`) for auto-generated API docs.

# Prisma
Good question — this is one of those decisions that's much easier to get right early than to refactor later. Here's how to structure things so moving to Prisma is a drop-in change rather than a rewrite.

## The key insight

With Prisma, **you don't hand-write entity classes** — Prisma generates TypeScript types directly from your `schema.prisma` file. So your `Post` entity essentially becomes a re-export of a Prisma-generated type instead of a class you maintain by hand.

The trick is to keep your **service layer as the only place that knows about Prisma**. Controllers, DTOs, and response shaping stay untouched.

## 1. Define the schema

```prisma
// prisma/schema.prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model Post {
  id        String   @id @default(uuid())
  title     String
  content   String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}
```

Run:

```bash
npx prisma migrate dev --name init
npx prisma generate
```

This generates a `Post` type in `@prisma/client` that matches your model exactly.

## 2. Update the entity to alias the Prisma type

```typescript
// src/posts/entities/post.entity.ts
import { Post as PrismaPost } from '@prisma/client';

export type Post = PrismaPost;
```

This is the only line that changes in your "entity" layer. Everything importing `Post` from this file keeps working — controller and service signatures don't change at all.

> If you ever need fields that exist in your domain but not in the DB (e.g. a computed `excerpt`), extend it: `export type Post = PrismaPost & { excerpt?: string };`

## 3. Add a `PrismaService`

This is the standard NestJS pattern — a thin injectable wrapper around `PrismaClient` that hooks into Nest's lifecycle.

```typescript
// src/prisma/prisma.service.ts
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
```

```typescript
// src/prisma/prisma.module.ts
import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Global() // available everywhere without re-importing
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
```

Register it once in `AppModule`:

```typescript
// src/app.module.ts
import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { PostsModule } from './posts/posts.module';

@Module({
  imports: [PrismaModule, PostsModule],
})
export class AppModule {}
```

## 4. Swap the service internals only

Controller, DTOs, `PostDto` — **none of these change**. Only `PostsService` swaps its in-memory array for Prisma calls.

```typescript
// src/posts/posts.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { Post } from './entities/post.entity';
import { Prisma } from '@prisma/client';

@Injectable()
export class PostsService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreatePostDto): Promise<Post> {
    return this.prisma.post.create({ data: dto });
  }

  findAll(): Promise<Post[]> {
    return this.prisma.post.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string): Promise<Post> {
    const post = await this.prisma.post.findUnique({ where: { id } });
    if (!post) {
      throw new NotFoundException(`Post with id ${id} not found`);
    }
    return post;
  }

  async update(id: string, dto: UpdatePostDto): Promise<Post> {
    try {
      return await this.prisma.post.update({ where: { id }, data: dto });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025' // Prisma "record not found"
      ) {
        throw new NotFoundException(`Post with id ${id} not found`);
      }
      throw error;
    }
  }

  async remove(id: string): Promise<void> {
    try {
      await this.prisma.post.delete({ where: { id } });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException(`Post with id ${id} not found`);
      }
      throw error;
    }
  }
}
```

Controller stays **word-for-word identical** to before — that's the point of the layering.

## Why this design pays off

| Layer | Knows about Prisma? | Why |
|---|---|---|
| Controller | No | Only talks in DTOs |
| DTO (`CreatePostDto`, etc.) | No | Plain validation classes, ORM-agnostic |
| Entity (`Post`) | Yes, but just a type alias | One line to change per model |
| Service | Yes | Only place doing actual data access |
| `PrismaService` | Yes, entirely | Isolated, swappable, mockable in tests |

A few extra tips for when you make this move:

- **`CreatePostDto` matching `Prisma.PostCreateInput`**: for simple models like this it lines up almost exactly, so `data: dto` works directly. For relations (e.g. `authorId`) you'll usually map DTO → Prisma input shape explicitly rather than passing the DTO straight through, since Prisma expects nested `connect: { id }` syntax for relations.
- **Testing**: because `PostsService` only depends on `PrismaService`, you can mock it trivially in unit tests without touching a real DB:
  ```typescript
  const mockPrisma = { post: { create: jest.fn(), findMany: jest.fn(), /* ... */ } };
  ```
- **Don't `export *` your whole Prisma client** into shared code — import `Post`, `Prisma` namespace, etc. explicitly where needed, to keep the ORM dependency visible and contained.

If you want, I can show the same pattern with `mapped-types`'s `OmitType`/`PickType` for cases where your DTO needs to diverge more from the Prisma input shape (e.g. handling relations or nested writes).

# Prisma relations
Let's extend the example by adding a relation — say each `Post` belongs to an `Author`. This is exactly the scenario where your DTO shape and Prisma's expected input shape diverge, and where `PickType`/`OmitType`/`IntersectionType` from `@nestjs/mapped-types` earn their keep.

## 1. Updated schema with a relation

```prisma
// prisma/schema.prisma
model Author {
  id    String @id @default(uuid())
  name  String
  posts Post[]
}

model Post {
  id        String   @id @default(uuid())
  title     String
  content   String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  author    Author   @relation(fields: [authorId], references: [id])
  authorId  String
}
```

After editing, regenerate:

```bash
npx prisma migrate dev --name add-author
npx prisma generate
```

Prisma's generated `PostCreateInput` type now looks roughly like this (simplified):

```typescript
// what Prisma expects internally — you don't write this, it's generated
type PostCreateInput = {
  title: string;
  content: string;
  author: {
    connect: { id: string };
  };
};
```

Notice the shape mismatch: your API client sends a flat `authorId: string`, but Prisma wants a nested `author: { connect: { id } }`. This is the divergence `PickType`/`OmitType` help manage — and why you shouldn't pass the DTO straight into `prisma.post.create()` once relations are involved.

## 2. DTO — flat and REST-friendly

Keep the DTO shaped the way a client naturally sends it (flat `authorId`), not the way Prisma internally wants it.

```typescript
// src/posts/dto/create-post.dto.ts
import { IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreatePostDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @IsString()
  @IsNotEmpty()
  content: string;

  @IsUUID()
  authorId: string;
}
```

## 3. Using `PickType` / `OmitType` for variants

Say you want an "internal" creation DTO (used by an admin endpoint or a seed script) that skips `authorId` because it's injected from the authenticated user instead of the request body.

```typescript
// src/posts/dto/create-post-internal.dto.ts
import { OmitType } from '@nestjs/mapped-types';
import { CreatePostDto } from './create-post.dto';

// Same as CreatePostDto but without authorId —
// the controller will inject it from the logged-in user
export class CreatePostInternalDto extends OmitType(CreatePostDto, [
  'authorId',
] as const) {}
```

Or the inverse with `PickType` — a DTO for a narrower endpoint that only lets clients update the title:

```typescript
// src/posts/dto/rename-post.dto.ts
import { PickType } from '@nestjs/mapped-types';
import { CreatePostDto } from './create-post.dto';

export class RenamePostDto extends PickType(CreatePostDto, ['title'] as const) {}
```

And `IntersectionType` when you need to merge two DTOs together (e.g. combining pagination params with a filter DTO):

```typescript
// src/posts/dto/find-posts.dto.ts
import { IntersectionType } from '@nestjs/mapped-types';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { PostFilterDto } from './post-filter.dto';

export class FindPostsDto extends IntersectionType(PaginationDto, PostFilterDto) {}
```

## 4. Service — mapping DTO shape → Prisma input shape

This is where the translation from flat DTO to nested Prisma input actually happens. Keep it explicit rather than spreading the DTO directly — it's more code but far easier to reason about once relations get complex.

```typescript
// src/posts/posts.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { Post } from './entities/post.entity';
import { Prisma } from '@prisma/client';

@Injectable()
export class PostsService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreatePostDto): Promise<Post> {
    const data: Prisma.PostCreateInput = {
      title: dto.title,
      content: dto.content,
      author: { connect: { id: dto.authorId } },
    };
    return this.prisma.post.create({ data });
  }

  async update(id: string, dto: UpdatePostDto): Promise<Post> {
    const data: Prisma.PostUpdateInput = {
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.content !== undefined && { content: dto.content }),
      ...(dto.authorId !== undefined && {
        author: { connect: { id: dto.authorId } },
      }),
    };

    try {
      return await this.prisma.post.update({ where: { id }, data });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException(`Post with id ${id} not found`);
      }
      throw error;
    }
  }

  findAll(): Promise<Post[]> {
    return this.prisma.post.findMany({
      include: { author: true }, // eager-load relation when needed
      orderBy: { createdAt: 'desc' },
    });
  }

  // findOne, remove unchanged from before
}
```

## 5. Response DTO reflecting the relation

If you're now returning `author` data too, extend `PostDto` accordingly, and keep it explicit about what's exposed:

```typescript
// src/posts/dto/post.dto.ts
import { Exclude, Expose, Type } from 'class-transformer';

class AuthorSummaryDto {
  @Expose()
  id: string;

  @Expose()
  name: string;
}

@Exclude()
export class PostDto {
  @Expose()
  id: string;

  @Expose()
  title: string;

  @Expose()
  content: string;

  @Expose()
  createdAt: Date;

  @Expose()
  updatedAt: Date;

  @Expose()
  @Type(() => AuthorSummaryDto)
  author?: AuthorSummaryDto;

  constructor(partial: Partial<PostDto>) {
    Object.assign(this, partial);
  }
}
```

## Why keep the DTO → Prisma mapping explicit

It's tempting to just do `this.prisma.post.create({ data: dto })` when the shapes happen to line up (like in the earlier no-relations example) — but as soon as any field is:

- a relation (`authorId` → `author: { connect }`)
- computed or derived (slugs, timestamps you set manually)
- renamed between API and DB (`body` in the API vs `content` in the DB)

...that shortcut breaks silently or throws confusing Prisma validation errors. Writing the mapping explicitly in the service means:

- **DTOs stay purely about API validation** — they don't need to know Prisma's nested-write syntax.
- **The service is the single seam** where API shape meets persistence shape — easy to find, easy to test, easy to swap ORMs again later if needed.
- **`PickType`/`OmitType`/`IntersectionType`** let you compose new DTO variants (admin-only fields, partial updates, filters) without duplicating validation decorators, while the mapping logic in the service handles translating whichever variant into what Prisma actually needs.
# Prisma @map — field-level mapping

Prisma handles this through the `@map` and `@@map` attributes in your schema — they let you keep idiomatic camelCase in your TypeScript code while the actual database columns/tables stay snake_case.

## `@map` — field-level mapping

Maps a single field name to a different DB column name.

```prisma
model Post {
  id        String   @id @default(uuid())
  title     String
  content   String
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt      @map("updated_at")
  authorId  String   @map("author_id")
  author    Author   @relation(fields: [authorId], references: [id])

  @@map("posts")
}
```

## `@@map` — model-level mapping

Maps the whole model/table name (e.g. Prisma model `Post` → actual table `posts`).

```prisma
model Author {
  id    String @id @default(uuid())
  name  String
  posts Post[]

  @@map("authors")
}
```

## What this actually does

- **In your database**: columns are `created_at`, `updated_at`, `author_id`; tables are `posts`, `authors` — standard SQL/Postgres convention.
- **In generated TypeScript**: the Prisma Client exposes `createdAt`, `updatedAt`, `authorId` — standard JS/TS convention.

So this works exactly as expected, with zero manual transformation:

```typescript
const post = await prisma.post.findUnique({ where: { id } });
console.log(post.createdAt); // camelCase — Prisma Client property
```

And under the hood, the SQL Prisma generates queries `created_at` — but you never see or touch that mapping outside the schema file.

## Where this fits your existing setup

Because your `Post` entity type is just an alias for the Prisma-generated type:

```typescript
// src/posts/entities/post.entity.ts
import { Post as PrismaPost } from '@prisma/client';

export type Post = PrismaPost;
```

...this mapping is completely transparent to the rest of your app. Your service, DTOs, and controller all just use `createdAt`/`updatedAt`/`authorId` — they never know or care that the underlying columns are snake_case. That's Prisma's schema layer doing the translation once, centrally, rather than you writing `created_at` → `createdAt` mapping logic anywhere in application code.

## A common convention: mapping the whole project at once

If your entire database follows snake_case consistently, most teams just apply `@map`/`@@map` to every field/model rather than case-by-case. Some also add a `datasource` naming convention check via linting, but Prisma itself has no global "auto-convert casing" flag — each mapping is explicit in the schema, which keeps things predictable when reading the schema file (you always know exactly what column name you'll get in raw SQL, migrations, or `$queryRaw` calls).

One practical note: if you ever use `prisma.$queryRaw` or `$executeRaw` for a custom query, you must use the **actual DB column names** (`created_at`), since raw SQL bypasses Prisma Client's mapping layer entirely — only the generated Client API (`prisma.post.findMany()`, etc.) applies the `@map` translation.