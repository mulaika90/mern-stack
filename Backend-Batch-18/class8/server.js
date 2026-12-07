import "dotenv/config";
import cors from "cors";
import app from "./src/app.js"
import connectDB from "./src/db/db.js"
import { createServer } from "http";

const port = Number(process.env.PORT || 3000);

if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI must be set in the backend .env file");
}

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be set to at least 32 characters in the backend .env file");
}

await connectDB();

app.use(cors({
    origin: "https://h-three-mu.vercel.app",
    credentials: true
}));

const httpServer = createServer(app);

httpServer.listen(port, () => {
    console.log(`Server listening on port ${port}`);
});