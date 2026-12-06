import mongoose from "mongoose"

const userSchema= new mongoose.Schema({
    username:{
        type: String,
        unique: true,
        required:true
    },
    email:  {
        type: String,
        unique: true,
        required:true
    },
    avatarUrl: {
        type: String,
        default: ""
    },
    password: {
        type: String,
        default: null
    },
    googleId: {
        type: String,
        unique: true,
        sparse: true
    },
    role:{
        type: String,
        default: "customer",
        enum:["customer","provider","admin"]
    },
    isBlocked: {
        type: Boolean,
        default: false
    },
    favoriteProviders: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "user"
    }],
    providerProfile:{
        serviceType:{
            type: String,
            default: ""
        },
        city:{
            type: String,
            default: ""
        },
        documents:[{
            name: String,
            url: String,
            mimeType: String,
            uploadedAt: {
                type: Date,
                default: Date.now
            }
        }],
        verificationStatus:{
            type: String,
            enum:["not_requested","pending","verified","rejected"],
            default:"not_requested"
        },
        unreadCount:{
            type:Number,
            default:0
        }
    },
    walletBalance: {
        type: Number,
        min: 0,
        default: 5000
    },
    walletTransactions: [{
        booking: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "booking",
            required: true
        },
        idempotencyKey: {
            type: String,
            required: true
        },
        receiptNumber: {
            type: String,
            required: true
        },
        amount: {
            type: Number,
            min: 1,
            required: true
        },
        paidAt: {
            type: Date,
            default: Date.now
        }
    }],
    unreadNotificationCount: {
        type: Number,
        default: 0,
        min: 0
    },
    cart:[{
        product:{
            type:mongoose.Schema.Types.ObjectId,
            ref:"product",
            required:true
        },
        quantity:{
            type:Number,
            required:true,
            min:1,
            default:1
        }
    }]
})
const userModel = mongoose.model("user",userSchema)
export default userModel
