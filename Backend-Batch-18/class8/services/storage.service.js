import ImageKit from '@imagekit/nodejs';

const client = new ImageKit({
  privateKey: process.env.IMAGEKIT_PRIVATE_KEY
});

async function uploadFile(buffer, fileName = `upload-${Date.now()}.bin`, folder = "uploads"){
    const response = await client.files.upload({
        file: buffer.toString("base64"),
        fileName,
        folder
      });
      return response
}
export default uploadFile