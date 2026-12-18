import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { authRouter } from "./routes/auth.js";
import { booksRouter } from "./routes/books.js";
import { healthRouter } from "./routes/health.js";
import { tagsRouter } from "./routes/tags.js";

export const app = express();

app.disable("x-powered-by");
app.use(helmet());
app.use(express.json());
app.use(cookieParser());

app.use("/health", healthRouter);
app.use("/auth", authRouter);
app.use("/books", booksRouter);
app.use("/tags", tagsRouter);

app.use(notFoundHandler);
app.use(errorHandler);
