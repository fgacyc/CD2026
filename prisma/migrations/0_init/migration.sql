-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "visitors" (
    "id" UUID NOT NULL,
    "photos_used" INTEGER NOT NULL,

    CONSTRAINT "visitors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "photos" (
    "id" UUID NOT NULL,
    "seq" SERIAL NOT NULL,
    "owner" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "details" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "photos_seq_key" ON "photos"("seq");

-- CreateIndex
CREATE INDEX "photos_owner" ON "photos"("owner");

-- AddForeignKey
ALTER TABLE "photos" ADD CONSTRAINT "photos_owner_fkey" FOREIGN KEY ("owner") REFERENCES "visitors"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

